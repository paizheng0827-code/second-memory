// Windows offline fallback for Electron builds that expose no local Web Speech voices.
const { execFile } = require('node:child_process');
const path = require('node:path');

// The program is constant. The word goes to stdin, never into the command line.
const synthesize = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$word = [Console]::In.ReadToEnd().Trim()
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$stream = New-Object System.IO.MemoryStream
try {
  $us = $voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'en-US' } | Select-Object -First 1
  if ($null -eq $us) { throw 'NO_US_VOICE' }
  $voice.SelectVoice($us.VoiceInfo.Name)
  $voice.Rate = -2
  $voice.SetOutputToWaveStream($stream)
  $voice.Speak($word)
  $voice.SetOutputToNull()
  $bytes = $stream.ToArray()
  [Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)
} finally {
  $voice.Dispose()
  $stream.Dispose()
}
`;

let active = null;
function renderUSAudio(value) {
  if (typeof value !== 'string' || !/[A-Za-z]/.test(value) || value.length > 160 || /[\x00-\x1F]/.test(value)) {
    return Promise.reject(new Error('请输入英文单词或词组。'));
  }
  if (process.platform !== 'win32') return Promise.reject(new Error('本机没有可用的美式英语语音。'));
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (active) active.kill();
  const word = value.replace(/[’‘]/g, "'").replace(/[‐‑–—]/g, '-').replace(/[^\x20-\x7e]/g, ' ');
  return new Promise((resolve, reject) => {
    const child = execFile(exe, ['-NoProfile', '-NonInteractive', '-Command', synthesize],
      { windowsHide: true, timeout: 12000, encoding: 'buffer', maxBuffer: 4 * 1024 * 1024 },
      (error, audio) => {
        if (active === child) active = null;
        if (error || audio.length < 44 || audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
          return reject(new Error('请在 Windows 语音设置中安装英语（美国）语音后重试。'));
        }
        resolve(audio);
      });
    active = child;
    child.stdin.on('error', () => {}); // Replaced by a newer request before the read.
    child.stdin.end(word, 'ascii');
  });
}
module.exports = { renderUSAudio };
