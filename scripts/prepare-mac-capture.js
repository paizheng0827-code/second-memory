// Compile the native macOS capture helper once for both desktop architectures.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
if (process.platform !== 'darwin') process.exit(0);

const root = path.resolve(__dirname, '..');
const directory = path.join(root, '.local-mac-capture');
fs.mkdirSync(directory, { recursive: true });
const source = path.join(root, 'mac-capture.swift');
const output = path.join(directory, 'mac-capture');
const architectures = ['arm64', 'x86_64'];
const parts = architectures.map(arch => path.join(directory, `mac-capture-${arch}`));
try {
  for (const [index, arch] of architectures.entries()) {
    execFileSync('xcrun', ['swiftc', '-swift-version', '5', '-O', '-target', `${arch}-apple-macosx11.0`, source, '-o', parts[index]], { stdio: 'inherit' });
  }
  execFileSync('lipo', ['-create', ...parts, '-output', output], { stdio: 'inherit' });
  execFileSync('codesign', ['--force', '--timestamp=none', '--sign', '-', output], { stdio: 'inherit' });
  execFileSync(output, ['--self-test'], { stdio: 'inherit' });
  console.log('macOS capture helper ready for Apple Silicon and Intel.');
} finally {
  for (const part of parts) if (fs.existsSync(part)) fs.unlinkSync(part);
}
