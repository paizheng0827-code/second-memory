// Regenerate the checked-in Windows multi-resolution icon and brand image with npm run icons.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const art = () => require('../buddy-art.js').draw({seed:'00000000000000000000000000000013',hatched:true});
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(),'second-memory-icon-')));
app.disableHardwareAcceleration();
const out = path.resolve(__dirname, '../assets');
const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];

async function rasterize(svg, sizes) {
  const picture = new Image();
  picture.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await picture.decode();
  return sizes.map(size => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, 0, 0, size, size);
    if (!ctx.getImageData(size/2,size/2,1,1).data[3]) throw Error('Empty artwork');
    return canvas.toDataURL('image/png').split(',')[1];
  });
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({show:false, webPreferences:{sandbox:true, contextIsolation:true}});
  await window.loadURL('about:blank');
  const data = await window.webContents.executeJavaScript(
    `(${rasterize.toString()})(${JSON.stringify(art())}, ${JSON.stringify([...sizes,512])})`);
  const pngs = data.map(base64 => Buffer.from(base64, 'base64'));
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'xinggu.png'),pngs.pop());
  const directory = Buffer.alloc(6+16*sizes.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  let offset = directory.length;
  for (const [i, png] of pngs.entries()) {
    const position = 6 + 16*i;
    directory[position] = directory[position+1] = sizes[i] % 256;
    directory.writeUInt16LE(1, position+4);
    directory.writeUInt16LE(32, position+6);
    directory.writeUInt32LE(png.length, position+8);
    directory.writeUInt32LE(offset, position+12);
    offset += png.length;
  }
  fs.writeFileSync(path.join(out,'xinggu.ico'),Buffer.concat([directory,...pngs]));
  console.log('ICONS_READY', sizes.join(','));
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
