# Fieldwork

Fieldwork connects students with organizations offering hands-on projects. It uses Flask, Jinja, and SQLite, with a responsive browser interface. The homepage opens on a CSS 3D project studio with a scroll-driven camera, followed by Discover. Six sample listings make Discover browsable immediately.

## Run locally

Use Python 3.10 or later.

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

On Windows, activate with `.venv\Scripts\activate` in PowerShell, then use the same install and run commands. Open http://127.0.0.1:3000. The app creates its database and signing key in `instance/` on first run. `FIELDWORK_INSTANCE` overrides that directory. `HOST` and `PORT` override the local binding.

## Try a project from start to finish

1. Register an organization, fill in its profile, and post a project.
2. In another browser session, register a student and add comma-separated skills. Discover supports keyword search and category filtering. Matches ranks available projects by skill overlap.
3. Apply to the project as the student. As the organization, accept the application, create the team, and add a milestone.
4. As the student, submit a deliverable link. As the organization, mark the milestone complete and leave feedback.
5. As the student, open Portfolio from Workspace and download a standalone HTML portfolio containing the work and feedback.

The basic recommendation engine runs locally and uses matching skills. Payments, video meetings, and a native mobile application are deferred.

## Animation, 3D, and dependency attribution

| Dependency / Asset | License | Use |
| --- | --- | --- |
| [Flask](https://flask.palletsprojects.com/) `3.1.3` | BSD-3-Clause | Server routing, Jinja templates, session management, and CSRF/input handling (`requirements.txt`). |
| [Three.js](https://threejs.org/) `0.187.0` | MIT | Bundled locally (`static/vendor/three.module.js`, `static/vendor/three.core.js`, [LICENSE-three.md](static/vendor/LICENSE-three.md)). Renders the `/register` 3D lavender ribbon, glass forms, and orbiting particles with pointer parallax, reduced-motion static framing, visibility pause, mobile cost limiting, and `ribbon.png` fallback. |
| [Anime.js](https://github.com/juliangarnier/anime) `4.2.2` | MIT | Bundled locally (`static/vendor/anime.esm.min.js`, [LICENSE-anime.md](static/vendor/LICENSE-anime.md)). Powers supporting copy reveals, registration motion, and the dock’s spring notch and ink-dot hop. |
| [Manrope](https://github.com/sharanda/manrope) & [DM Sans](https://github.com/googlefonts/dm-sans) | SIL OFL 1.1 | Bundled locally in `static/fonts/` with license files (`OFL-manrope.txt`, `OFL-dm-sans.txt`). |
| [Blender](https://github.com/blender/blender) | GPL | `tools/render_hero.py` renders `static/ribbon.png` for the `/register` WebGL fallback. Bundled pre-rendered; Blender is only needed to regenerate it. |
| [3Blue1Brown Manim](https://github.com/3b1b/manim) | MIT | Optional ManimGL scene (`tools/manim_title.py`) for a demo-video title. |
| [Aseprite](https://github.com/aseprite/aseprite) | EULA | Optional CLI exporter (`tools/export_sprite.py`) for editable pixel sprite sheets. |

```sh
blender -b --python tools/render_hero.py
manimgl tools/manim_title.py FieldworkTitle -w
python tools/export_sprite.py artwork.aseprite media/sprites
```

The home studio uses CSS perspective and native scroll, with a static composition for reduced motion and for browsers with JavaScript disabled. Its sample atlas illustration (`static/studio-map.webp`) was generated with OpenAI ImageGen. The registration screen uses bundled Three.js and Blender artwork. ManimGL and Aseprite are optional authoring tools and are not required to serve any page. The interface respects `prefers-reduced-motion`, pauses WebGL rendering when the tab is hidden, and keeps `/register` usable without JavaScript or WebGL.

## Verify and publish the source

```sh
python -m tools.smoke_test
```

The included GitHub Actions workflow runs the same check when this source is pushed to a GitHub repository or opened as a pull request. To publish your own copy, create an empty repository you control and push this directory:

```sh
git init -b main
git add .
git commit -m "Build Fieldwork"
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

The preview uses the Flask development server. For a deployment, run `app:app` with a production WSGI server, point `FIELDWORK_INSTANCE` at a persistent directory, set `FIELDWORK_SECRET` to a private random value, and set `FIELDWORK_SECURE_COOKIE=1` when the app is served over HTTPS. The optional `FIELDWORK_SOURCE_ZIP` setting enables the preview's source archive download route.
