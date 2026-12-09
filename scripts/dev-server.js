require('./load-env');
const app = require('../api/index.js');
const express = require('express'), path = require('path'), fs = require('fs');
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist) && process.env.SERVE_CLIENT === 'true') { app.use(express.static(dist)); app.get(/^(?!\/api).*/, (q, r) => r.sendFile(path.join(dist, 'index.html'))); }
const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
