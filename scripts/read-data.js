const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');

module.exports = function readData(source) {
  const packed = path.join('data', path.basename(source) + '.gz');
  if (fs.existsSync(packed)) return gunzipSync(fs.readFileSync(packed)).toString('utf8');
  return fs.readFileSync(source, 'utf8');
};
