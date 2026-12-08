import os
import secrets
import sqlite3
import tempfile
from contextlib import closing
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

from flask import (Flask, abort, flash, g, jsonify, redirect, render_template, request,
                   send_file, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash

ROOT = Path(__file__).resolve().parent
CATEGORIES = ('Design', 'Development', 'Research', 'Social Impact')
def resolve_instance():
    configured = os.environ.get('FIELDWORK_INSTANCE')
    if configured:
        path = Path(configured)
        path.mkdir(parents=True, exist_ok=True)
        return path
    if not os.environ.get('VERCEL'):
        path = ROOT / 'instance'
        try:
            path.mkdir(parents=True, exist_ok=True)
            if os.access(path, os.W_OK):
                return path
        except OSError:
            pass
    fallback = Path(tempfile.gettempdir()) / 'fieldwork-instance'
    fallback.mkdir(parents=True, exist_ok=True)
    return fallback


app = Flask(__name__)
instance = resolve_instance()
secret = instance / 'secret'
if os.environ.get('FIELDWORK_SECRET'):
    app.secret_key = os.environ['FIELDWORK_SECRET']
else:
    try:
        with open(secret, 'x', opener=lambda path, flags: os.open(path, flags, 0o600)) as file:
            file.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    app.secret_key = secret.read_text(encoding='utf-8')
app.config.update(MAX_CONTENT_LENGTH=64 * 1024, SESSION_COOKIE_SAMESITE='Lax',
                  SESSION_COOKIE_SECURE=os.environ.get('FIELDWORK_SECURE_COOKIE') == '1',
                  DATABASE=instance / 'fieldwork.sqlite3')


def connect():
    db = sqlite3.connect(app.config['DATABASE'], timeout=10)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    return db


def db():
    if 'db' not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_error):
    connection = g.pop('db', None)
    if connection is not None:
        connection.close()


DEMO = [
    ('Brand Identity for a Climate Startup', 'Help a climate-tech team develop a fresh visual identity for a lower-carbon future.', 'Design', 'Figma, Branding, UI/UX', '4 weeks'),
    ('Build an Open Data Dashboard', 'Make public datasets accessible through a clear, interactive dashboard for local communities.', 'Development', 'Python, React, Data Viz', '6 weeks'),
    ('Map Urban Biodiversity', 'Turn community observations into insights that help protect green spaces across the city.', 'Research', 'GIS, Research, Data Analysis', '5 weeks'),
    ('Design a Community Resource Guide', 'Help a local nonprofit make its services easier for families to find.', 'Social Impact', 'Writing, Research', '3 weeks'),
    ('Prototype a Learning Companion', 'Create a small interactive prototype for students building their first portfolio.', 'Design', 'Figma, Prototyping', '4 weeks'),
    ('Build a Volunteer Scheduling Tool', 'Give volunteer coordinators a simpler way to organize weekly shifts.', 'Development', 'Python, SQL', '5 weeks'),
]


def init():
    with closing(connect()) as connection, connection:
        connection.executescript((ROOT / 'schema.sql').read_text(encoding='utf-8'))
        password = generate_password_hash(secrets.token_urlsafe())
        new_owners = {}
        for name, email in [
            ('Leafline Studio', 'leafline@example.invalid'),
            ('Civic Labs', 'civic@example.invalid'),
            ('Urban Ecology Collective', 'urban@example.invalid'),
        ]:
            result = connection.execute(
                "INSERT OR IGNORE INTO users(name,email,password,role) VALUES(?,?,?,'organization')",
                (name, email, password))
            if result.rowcount:
                new_owners[name] = result.lastrowid
        demo_owners = ('Leafline Studio', 'Civic Labs', 'Urban Ecology Collective')
        connection.executemany(
            'INSERT INTO projects(owner,title,summary,category,skills,duration) VALUES(?,?,?,?,?,?)',
            [(new_owners[demo_owners[index % 3]], *entry) for index, entry in enumerate(DEMO)
             if demo_owners[index % 3] in new_owners])


init()


@app.before_request
def prepare():
    g.user = db().execute('SELECT * FROM users WHERE id=?', (session.get('uid'),)).fetchone()
    if 'csrf' not in session:
        session['csrf'] = secrets.token_urlsafe(32)
    if request.method == 'POST' and not secrets.compare_digest(
        request.form.get('csrf', '').encode(), session['csrf'].encode()
    ):
        abort(400, 'Invalid form token. Reload the page and try again.')


def require(role=None):
    if g.user is None or (role and g.user['role'] != role):
        abort(403)
    return g.user['id']


def field(name, limit, required=True):
    value = request.form.get(name, '').strip()
    if (required and not value) or len(value) > limit:
        raise ValueError(f'Check the {name.replace("_", " ")} field.')
    return value


@app.errorhandler(ValueError)
def invalid(error):
    if request.endpoint == 'project_action' and project_json_requested():
        return jsonify(error=str(error)), 400
    return render_template('screen.html', page='error', title='Check your input', message=str(error)), 400


@app.errorhandler(403)
@app.errorhandler(404)
def http_error(error):
    return render_template('screen.html', page='error', title=error.name, message=error.description), error.code


def get_project(pid):
    project = db().execute(
        'SELECT p.*, u.name organization FROM projects p JOIN users u ON u.id=p.owner WHERE p.id=?',
        (pid,)).fetchone()
    if project is None:
        abort(404)
    return project


@app.get('/')
def discover():
    category = request.args.get('category', '')
    query = request.args.get('q', '').strip()[:120]
    rows = db().execute(
        "SELECT p.*, u.name organization, u.email LIKE '%.invalid' is_sample "
        "FROM projects p JOIN users u ON u.id=p.owner "
        "ORDER BY CASE WHEN u.email LIKE '%.invalid' THEN 1 ELSE 0 END, "
        "CASE WHEN u.email LIKE '%.invalid' THEN p.id ELSE -p.id END"
    ).fetchall()
    counts = {name: sum(row['category'] == name for row in rows) for name in CATEGORIES}
    projects = [row for row in rows if (not category or row['category'] == category)
                and query.casefold() in ' '.join(str(value) for value in row[:-1]).casefold()]
    featured = next((row for row in rows if not row['is_sample'] or row['title'] == DEMO[2][0]),
                    rows[0] if rows else None)
    return render_template('discover.html', projects=projects, categories=CATEGORIES,
                           category=category, query=query, counts=counts, total=len(rows),
                           featured=featured)


@app.route('/<any(login, register):mode>', methods=['GET', 'POST'])
def auth(mode):
    if mode == 'register':
        selected_role = request.args.get('role', 'student')
        if selected_role not in ('student', 'organization'):
            selected_role = 'student'
        form_values = {'name': '', 'email': '', 'role': selected_role}
        errors = {}
        if request.method == 'POST':
            raw_role = request.form.get('role', '').strip()
            form_values = {
                'name': request.form.get('name', '').strip()[:80],
                'email': request.form.get('email', '').strip()[:254],
                'role': raw_role if raw_role in ('student', 'organization') else '',
            }
            name = request.form.get('name', '').strip()
            email = request.form.get('email', '').strip()
            password = request.form.get('password', '').strip()
            local, sep, domain = email.partition('@')
            if not form_values['role']:
                errors['role'] = 'Choose an account type.'
            if not 1 <= len(name) <= 80:
                errors['name'] = 'Enter a name of up to 80 characters.'
            if len(email) > 254 or not sep or not local or not domain:
                errors['email'] = 'Enter a valid email address.'
            if not 8 <= len(password) <= 128:
                errors['password'] = 'Use 8 to 128 characters.'
            if not errors:
                try:
                    with db():
                        uid = db().execute(
                            'INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)',
                            (name, email.lower(), generate_password_hash(password), raw_role)).lastrowid
                except sqlite3.IntegrityError:
                    errors['email'] = 'That email is already registered.'
            if errors:
                return render_template('register.html', errors=errors, form_values=form_values,
                                       title='Create your Fieldwork account'), 400
            session.clear()
            session['uid'] = uid
            return redirect(url_for('dashboard'))
        return render_template('register.html', title='Create your Fieldwork account', errors=errors, form_values=form_values)

    if request.method == 'POST':
        email = request.form.get('email', '').strip()[:254]
        try:
            lookup_email = field('email', 254).lower()
            password = field('password', 128)
        except ValueError:
            user = None
        else:
            user = db().execute('SELECT * FROM users WHERE email=?', (lookup_email,)).fetchone()
        if not user or not check_password_hash(user['password'], password):
            return render_template('login.html', email=email,
                                   error='Email or password is incorrect.'), 400
        session.clear()
        session['uid'] = user['id']
        return redirect(url_for('dashboard'))
    return render_template('login.html', email='', error=None)


@app.post('/logout')
def logout():
    session.clear()
    return redirect(url_for('discover'))


@app.route('/profile', methods=['GET', 'POST'])
def profile():
    uid = require()
    org = g.user['role'] == 'organization'
    fields = {'name': 80, 'bio': 1500, 'skills': 320}
    values = {key: g.user[key] for key in fields}
    errors = {}
    if request.method == 'POST':
        values = {key: request.form.get(key, '').strip() for key in fields}
        for key, limit in fields.items():
            try:
                field(key, limit, required=key == 'name')
            except ValueError:
                label = {'name': 'Organization name' if org else 'Name',
                         'bio': 'Description' if org else 'Bio',
                         'skills': 'Focus areas' if org else 'Skills'}[key]
                errors[key] = (f'Enter your {label.lower()}.' if not values[key]
                               else f'{label} must be {limit} characters or fewer.')
        wants_json = request.accept_mimetypes.best_match(('text/html', 'application/json')) == 'application/json'
        if not errors:
            try:
                with db():
                    db().execute('UPDATE users SET name=?,bio=?,skills=? WHERE id=?',
                                 (values['name'], values['bio'], values['skills'], uid))
            except sqlite3.OperationalError:
                app.logger.exception('Unable to save profile')
                errors['save'] = 'Your profile could not be saved. Try again.'
                if wants_json:
                    return jsonify(errors=errors), 503
            else:
                if wants_json:
                    return jsonify(profile=values)
                flash('Profile saved.')
                return redirect(url_for('profile'))
        if wants_json:
            return jsonify(errors=errors), 400

    projects = workspace_projects(uid, org)
    return render_template('profile.html', org=org, values=values, errors=errors,
                           projects=projects), (503 if 'save' in errors else 400 if errors else 200)


@app.get('/organizations/<int:uid>')
def organization(uid):
    org = db().execute("SELECT id,name,bio,skills FROM users WHERE id=? AND role='organization'", (uid,)).fetchone()
    if org is None:
        abort(404)
    projects = db().execute('SELECT *, ? organization FROM projects WHERE owner=?', (org['name'], uid)).fetchall()
    return render_template('screen.html', page='organization', title=org['name'], org=org, projects=projects)


@app.route('/projects/new', methods=['GET', 'POST'])
def post_project():
    uid = require('organization')
    if request.method == 'POST':
        category = field('category', 30)
        if category not in CATEGORIES:
            raise ValueError('Choose a project category.')
        with db():
            pid = db().execute(
                'INSERT INTO projects(owner,title,summary,category,skills,duration) VALUES(?,?,?,?,?,?)',
                (uid, field('title', 100), field('summary', 2200), category,
                 field('skills', 200), field('duration', 32))).lastrowid
        return redirect(url_for('project_detail', pid=pid))
    return render_template('screen.html', page='new', title='Post a project', categories=CATEGORIES)


@app.get('/projects/<int:pid>')
def project_detail(pid):
    project = get_project(pid)
    uid = g.user['id'] if g.user else None
    owned = uid == project['owner']
    application = db().execute('SELECT * FROM applications WHERE project=? AND student=?', (pid, uid)).fetchone()
    member = application and application['status'] == 'Accepted'
    team = db().execute('SELECT * FROM teams WHERE project=?', (pid,)).fetchone() if owned or member else None
    candidates = db().execute(
        'SELECT a.*,u.name,u.skills,u.bio FROM applications a JOIN users u ON u.id=a.student WHERE a.project=?',
        (pid,)).fetchall() if owned else []
    members = db().execute(
        "SELECT u.name FROM applications a JOIN users u ON u.id=a.student WHERE a.project=? AND a.status='Accepted'",
        (pid,)).fetchall() if team else []
    milestones = db().execute('SELECT * FROM milestones WHERE project=? ORDER BY due,id', (pid,)).fetchall() if team else []
    submissions = db().execute(
        'SELECT s.*,u.name FROM submissions s JOIN users u ON u.id=s.student WHERE s.project=? ORDER BY s.id DESC',
        (pid,)).fetchall() if team else []
    return render_template('project.html', title=project['title'], project=project, owned=owned,
                           application=application, team=team, candidates=candidates, members=members,
                           milestones=milestones, submissions=submissions, member=member)


def project_json_requested():
    return request.accept_mimetypes.best_match(('text/html', 'application/json')) == 'application/json'


@app.post('/projects/<int:pid>/<any(apply, review, team, milestone, complete, submit, feedback):action>')
def project_action(pid, action):
    uid = require()
    project = get_project(pid)
    owned = uid == project['owner']
    if action in ('review', 'team', 'milestone', 'complete', 'feedback') and not owned:
        abort(403)
    with db() as connection:
        connection.execute('BEGIN IMMEDIATE')
        if action == 'apply':
            require('student')
            connection.execute('INSERT OR IGNORE INTO applications(project,student,note) VALUES(?,?,?)',
                               (pid, uid, field('note', 2000)))
        elif action == 'review':
            decision = field('decision', 10)
            if decision not in ('Accepted', 'Declined'):
                raise ValueError('Choose Accept or Decline.')
            connection.execute(
                "UPDATE applications SET status=? WHERE project=? AND student=? AND status='Pending'",
                (decision, pid, field('student', 20)))
        elif action == 'team':
            if not connection.execute(
                "SELECT 1 FROM applications WHERE project=? AND status='Accepted'", (pid,)
            ).fetchone():
                raise ValueError('Accept a student before creating the team.')
            connection.execute('INSERT OR IGNORE INTO teams(project,name) VALUES(?,?)', (pid, field('name', 100)))
        else:
            if not connection.execute('SELECT 1 FROM teams WHERE project=?', (pid,)).fetchone():
                abort(404)
            if action == 'milestone':
                due = date.fromisoformat(field('due', 10)).isoformat()
                connection.execute('INSERT INTO milestones(project,title,due) VALUES(?,?,?)',
                                   (pid, field('title', 100), due))
            elif action == 'complete':
                connection.execute('UPDATE milestones SET done=1 WHERE project=? AND id=?', (pid, field('id', 20)))
            elif action == 'submit':
                if not connection.execute(
                    "SELECT 1 FROM applications WHERE project=? AND student=? AND status='Accepted'", (pid, uid)
                ).fetchone():
                    abort(403)
                url = field('url', 1000)
                parsed = urlsplit(url)
                if parsed.scheme not in ('http', 'https') or not parsed.hostname:
                    raise ValueError('Enter an HTTP or HTTPS deliverable link.')
                connection.execute('INSERT INTO submissions(project,student,title,url) VALUES(?,?,?,?)',
                                   (pid, uid, field('title', 100), url))
            elif action == 'feedback':
                connection.execute('UPDATE submissions SET feedback=? WHERE project=? AND id=?',
                                   (field('feedback', 2000), pid, field('id', 20)))
    messages = {
        'apply': 'Application sent.', 'review': 'Application reviewed.',
        'team': 'Team created.', 'milestone': 'Milestone added.',
        'complete': 'Milestone completed.', 'submit': 'Deliverable submitted.',
        'feedback': 'Feedback saved.',
    }
    destination = url_for('project_detail', pid=pid)
    message = messages[action]
    flash(message)
    if project_json_requested():
        return jsonify(location=destination, message=message)
    return redirect(destination)


def workspace_projects(uid, org):
    if org:
        return db().execute('SELECT * FROM projects WHERE owner=? ORDER BY id DESC', (uid,)).fetchall()
    return db().execute(
        'SELECT p.*,a.status FROM projects p JOIN applications a ON a.project=p.id '
        'WHERE a.student=? ORDER BY p.id DESC', (uid,)).fetchall()


@app.get('/workspace')
def dashboard():
    if not g.user:
        return redirect(url_for('auth', mode='login'))
    uid = g.user['id']
    org = g.user['role'] == 'organization'
    connection = db()
    if org:
        applications = connection.execute(
            'SELECT p.id project_id, p.title project_title, u.name student_name '
            'FROM applications a JOIN projects p ON p.id=a.project JOIN users u ON u.id=a.student '
            "WHERE p.owner=? AND a.status='Pending' ORDER BY p.id DESC, a.student LIMIT 8", (uid,)
        ).fetchall()
        milestones = connection.execute(
            'SELECT m.*, p.title project_title FROM milestones m JOIN projects p ON p.id=m.project '
            'WHERE p.owner=? AND m.done=0 ORDER BY m.due, m.id LIMIT 8', (uid,)
        ).fetchall()
        work = connection.execute(
            'SELECT s.id, s.project, s.title, p.title project_title, u.name student_name '
            'FROM submissions s JOIN projects p ON p.id=s.project JOIN users u ON u.id=s.student '
            "WHERE p.owner=? AND trim(s.feedback)='' ORDER BY s.id DESC LIMIT 8", (uid,)
        ).fetchall()
    else:
        applications = []
        milestones = connection.execute(
            'SELECT m.*, p.title project_title FROM milestones m JOIN projects p ON p.id=m.project '
            "JOIN applications a ON a.project=m.project WHERE a.student=? AND a.status='Accepted' "
            'AND m.done=0 ORDER BY m.due, m.id LIMIT 8', (uid,)
        ).fetchall()
        work = connection.execute(
            'SELECT s.id, s.project, s.title, s.feedback, p.title project_title, u.name organization '
            'FROM submissions s JOIN projects p ON p.id=s.project JOIN users u ON u.id=p.owner '
            "WHERE s.student=? AND trim(s.feedback)<>'' ORDER BY s.id DESC LIMIT 8", (uid,)
        ).fetchall()
    return render_template('workspace.html', title='Your workspace', org=org,
                           projects=workspace_projects(uid, org), applications=applications,
                           milestones=milestones, work=work)


def tags(value):
    return {part.strip().casefold() for part in value.split(',') if part.strip()}


@app.get('/matches')
def matches():
    if not g.user:
        return redirect(url_for('auth', mode='login'))
    uid = require('student')
    skills = tags(g.user['skills'])
    projects = db().execute(
        'SELECT p.*,u.name organization FROM projects p JOIN users u ON u.id=p.owner WHERE NOT EXISTS '
        '(SELECT 1 FROM applications a WHERE a.project=p.id AND a.student=?)', (uid,)).fetchall()
    ranked = [(p, sorted(skills & tags(p['skills']))) for p in projects]
    ranked = sorted((entry for entry in ranked if entry[1]), key=lambda entry: -len(entry[1]))
    return render_template('matches.html', title='Project matches', ranked=ranked)


@app.get('/portfolio')
def portfolio():
    if not g.user:
        return redirect(url_for('auth', mode='login'))
    uid = require('student')
    submissions = db().execute(
        'SELECT s.*, p.title project_title, u.name organization FROM submissions s '
        'JOIN projects p ON p.id=s.project JOIN users u ON u.id=p.owner WHERE s.student=? ORDER BY s.id DESC',
        (uid,)).fetchall()
    if request.args.get('download') == '1':
        return render_template('portfolio.html', submissions=submissions), 200, {
            'Content-Disposition': 'attachment; filename=fieldwork-portfolio.html'}
    return render_template('work_portfolio.html', title='Your portfolio', submissions=submissions)


@app.get('/download/source')
def source_zip():
    path = os.environ.get('FIELDWORK_SOURCE_ZIP')
    if not path or not Path(path).is_file():
        abort(404)
    return send_file(path, as_attachment=True, download_name='fieldwork-source.zip')


if __name__ == '__main__':
    app.run(host=os.environ.get('HOST', '127.0.0.1'), port=int(os.environ.get('PORT', '3000')))
