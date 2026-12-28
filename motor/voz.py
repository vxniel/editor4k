"""Voz de locutor (Piper) y música original para una historia. Uso: python motor/voz.py historia.json carpeta_salida"""
import json, re, sys
from pathlib import Path
import numpy as np, soundfile as sf
from piper import PiperVoice, SynthesisConfig

RAIZ = Path(__file__).resolve().parent.parent
MODELO = RAIZ / ".cache" / "es_ES-davefx-medium.onnx"
# Palabras que el locutor lee mejor escritas de otra forma. Agrega aquí las tuyas.
PRONUNCIA = {"Hachikō": "Jáchico", "Shibuya": "Shibúya", "Olympic": "Olímpic", "picking": "píquin", "Team": "tim"}
SR = 22050

def decir(voz, texto):
    for a, b in PRONUNCIA.items():
        texto = re.sub(rf"\b{a}\b", b, texto)
    partes = []
    for fon in voz.phonemize(texto):
        fon = ["s" if f == "θ" else f for f in fon]  # seseo: suena latino, no de España
        a = voz.phoneme_ids_to_audio(voz.phonemes_to_ids(fon), SynthesisConfig(length_scale=1.13, noise_scale=.55, noise_w_scale=.65))
        a = np.asarray(a[0] if isinstance(a, tuple) else a, np.float32).ravel()
        a = a / max(1e-6, np.abs(a).max()) * .85
        q = np.where(np.abs(a) > .012)[0]
        partes += [a[max(0, q[0] - 400): q[-1] + 1800], np.zeros(int(SR * .30), np.float32)]
    return np.concatenate(partes[:-1])

ACORDES = {  # progresiones propias, en notas MIDI
    "nostalgia": (60, [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]]),
    "misterio": (52, [[38, 57, 62, 65], [34, 58, 62, 65], [41, 57, 60, 65], [33, 57, 61, 64]]),
    "tension": (84, [[40, 52, 55, 59], [36, 52, 55, 60], [45, 52, 57, 60], [35, 54, 57, 59]]),
    "alegre": (104, [[48, 60, 64, 67], [45, 60, 64, 69], [41, 60, 65, 69], [43, 59, 62, 67]]),
}
def musica(tipo, dur):
    sr = 44100; bpm, prog = ACORDES.get(tipo, ACORDES["nostalgia"]); n = int((dur + 4) * sr); y = np.zeros(n); golpe = 60 / bpm
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    def nota(m, t, d, v):
        i = int(t * sr)
        if i >= n: return
        x = np.arange(min(int(d * sr), n - i)) / sr; f = hz(m)
        s = sum(np.sin(2 * np.pi * f * k * np.sqrt(1 + .0004 * k * k) * x) * np.exp(-x * (.8 + .5 * k)) / k ** 1.6 for k in range(1, 8))
        y[i:i + len(x)] += s * np.minimum(1, x / .004) * v
    def colchon(m, t, d, v):
        i = int(t * sr)
        if i >= n: return
        x = np.arange(min(int(d * sr), n - i)) / sr
        s = sum(np.sin(2 * np.pi * hz(m) * k * (1 + e) * x) / k ** 2 for k in (1, 2, 3) for e in (-.0015, .0015))
        y[i:i + len(x)] += s * np.minimum(1, x / 1.2) * np.clip((d - x) / 1.2, 0, 1) * v
    r = np.random.default_rng(7); t = 0; c = 0
    while t < dur + 1:
        a = prog[c % 4]; nota(a[0], t, 4, .5)
        for m in a[1:]: colchon(m, t, golpe * 4 + 1.2, .035)
        for k in range(8 if bpm > 70 else 4):
            paso = golpe / 2 if bpm > 70 else golpe
            nota(a[1 + (k * 2 + c) % 3] + 12 * (k % 3 > 0), t + k * paso + r.uniform(0, .015), 3, .26 if k % 2 else .36)
        t += golpe * 4; c += 1
    ir = r.standard_normal(int(2.2 * sr)) * np.exp(-np.arange(int(2.2 * sr)) / sr * 3); ir /= np.sqrt((ir ** 2).sum()); L = 1 << int(np.ceil(np.log2(n + len(ir))))
    y = y + .35 * np.fft.irfft(np.fft.rfft(y, L) * np.fft.rfft(ir, L), L)[:n]; y = y[:int(dur * sr)]
    return y / np.abs(y).max() * .8, sr

if __name__ == "__main__":
    h = json.loads(Path(sys.argv[1]).read_text("utf8")); out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 3:  # segunda pasada: música con la duración final
        y, sr = musica(h.get("musica"), float(sys.argv[3])); sf.write(out / "musica.wav", y, sr); sys.exit()
    v = PiperVoice.load(str(MODELO)); d = []
    for i, e in enumerate(h["escenas"]):
        t = e.get("voz", "").strip()
        if not t: d.append(0); continue
        a = decir(v, t); sf.write(out / f"voz{i}.wav", a, SR); d.append(round(len(a) / SR, 3))
    (out / "voces.json").write_text(json.dumps(d))
