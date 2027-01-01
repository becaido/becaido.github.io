# becaido.github.io

Static files for becaido's blog on GitHub Pages.

## Files

- `index.html` - Main page template
- `blog/hello-world/` - Hello World post and its analog clock script
- `styles.css` - Layout and typography styles
- `script.js` - Updates the footer year and runs the desktop cursor bubble
- `.nojekyll` - Tells GitHub Pages to serve files without Jekyll
- `.gitignore` - Files kept out of Git

## Local preview

With Python installed, run this from the repository root:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000` in a browser. Press `Ctrl+C` to stop the server.

If you use VS Code, you can also install the Live Server extension, right-click `index.html`, and pick **Open with Live Server**. Use a local server rather than opening `index.html` directly via `file://` so links without `index.html` resolve properly.

## Publishing

When the site is ready to go live:

```powershell
git add .
git commit -m "Initial site"
git push -u origin main
```

Before pushing, make sure the repository is set to **Public**. Under **Settings > Pages**, set the source to **Deploy from a branch**, branch `main`, folder `/ (root)`.
