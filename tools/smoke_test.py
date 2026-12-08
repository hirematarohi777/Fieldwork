"""Exercise the full two-role workflow in an isolated SQLite database."""
import os
import re
import tempfile

with tempfile.TemporaryDirectory() as instance:
    os.environ['FIELDWORK_INSTANCE'] = instance
    from app import app

    app.testing = True
    org, student, outsider = (app.test_client() for _ in range(3))

    def post(client, path, expected=302, **data):
        client.get('/')
        with client.session_transaction() as session:
            data['csrf'] = session['csrf']
        response = client.post(path, data=data)
        assert response.status_code == expected, (path, response.status_code)
        return response

    def contains(client, path, value):
        response = client.get(path)
        assert response.status_code == 200, (path, response.status_code)
        assert value.encode() in response.data, (path, value)
        return response

    contains(student, '/', 'Brand Identity')
    assert b'Brand Identity' not in student.get('/?category=Research').data
    contains(student, '/?q=dashboard', 'Open Data Dashboard')
    post(org, '/register', name='Test Studio', role='organization', email='org@example.test', password='strong-pass')
    post(org, '/profile', name='Test Studio', bio='Arts organization', skills='Animation')
    result = post(org, '/projects/new', title='Make a 3D film', summary='An animated short',
                  category='Design', duration='3 weeks', skills='Blender, Python')
    project = result.location
    post(student, '/register', name='Test Student', role='student', email='student@example.test', password='strong-pass')
    post(student, '/profile', name='Test Student', bio='3D animator', skills='Blender')
    contains(student, '/matches', 'Make a 3D film')
    post(student, project + '/apply', note='I would like to animate this.')
    post(student, project + '/apply', note='Duplicate application')
    contains(org, project, 'I would like to animate this.')
    assert b'Duplicate application' not in org.get(project).data
    student_id = re.search(rb'name="student" value="(\d+)"', org.get(project).data)[1].decode()
    post(org, project + '/review', student=student_id, decision='Accepted')
    post(org, project + '/team', name='Animation team')
    post(org, project + '/milestone', title='Storyboard', due='2027-01-15')
    contains(student, project, 'Animation team')
    contains(student, project, 'Storyboard')
    post(student, project + '/complete', 403, id='1')
    post(org, project + '/complete', id='1')
    contains(student, project, 'Complete')
    post(outsider, project + '/submit', 403, title='Unauthorized', url='https://example.com/film')
    post(student, project + '/submit', 400, title='Bad link', url='javascript:alert(1)')
    post(student, project + '/submit', title='Short film', url='https://example.com/film')
    post(org, project + '/feedback', id='1', feedback='Excellent timing.')
    portfolio = contains(student, '/portfolio?download=1', 'Excellent timing.')
    assert 'attachment' in portfolio.headers['Content-Disposition']
    post(student, '/logout')
    post(student, '/login', email='student@example.test', password='strong-pass')
    contains(student, '/workspace', 'Accepted')
    assert org.post(project + '/team', data={'name': 'Invalid CSRF'}).status_code == 400

print('Fieldwork workflow passed.')
