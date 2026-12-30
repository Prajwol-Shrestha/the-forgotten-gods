"""Audio pipeline: sourced recordings -> game-ready files (D-56).

Edits only (trim, loop crossfade, loudness normalisation, slicing one-shots out of
longer takes, mono/stereo, encode). Nothing is synthesised. Needs ffmpeg.

Usage:  python3 tools/audio/process.py <download_dir> <out_dir>
The recipe table below is the single source for what ships; CREDITS.md is written
from it so every shipped file has its origin, creator and licence.
"""
import array, json, os, subprocess, sys

SR = 44100

# kind: bed (stereo loop), loop (mono spatial loop), shot (mono one-shot, trimmed),
#       slice (mono one-shots cut from a longer take), music (stereo).
# src: "fs:<id>" Freesound, "oga:<file>" OpenGameArt.  All entries CC0 (checked at download).
RECIPES = [
    # Ambience beds (Nythvale)
    dict(out="nythvale/amb/wind_cold", src="fs:117513", kind="bed", start=20, dur=75, lufs=-24),
    dict(out="nythvale/amb/wind_storm", src="fs:505999", kind="bed", start=30, dur=75, lufs=-24),
    dict(out="nythvale/amb/wind_trees", src="fs:86345", kind="bed", start=2, dur=60, lufs=-26),
    dict(out="nythvale/amb/wind_walls", src="fs:69512", kind="bed", start=10, dur=70, lufs=-28),
    dict(out="nythvale/amb/crows_far", src="fs:214869", kind="bed", start=5, dur=90, lufs=-32),
    dict(out="nythvale/amb/ice_lake", src="fs:737896", kind="bed", start=0, dur=56, lufs=-30),
    dict(out="shared/amb/cave_drips", src="fs:177958", kind="bed", start=2, dur=80, lufs=-28),
    # Spatial loops
    dict(out="shared/emit/fire_hearth", src="fs:563766", kind="loop", start=1, dur=48, lufs=-20),
    # Footsteps (sliced from walking takes)
    dict(out="shared/foot/snow", src="fs:559459", kind="slice", start=3, dur=60, count=8, lufs=-20),
    dict(out="shared/foot/wood", src="fs:459970", kind="slice", start=0, dur=26, count=8, lufs=-20),
    dict(out="shared/foot/stone", src="fs:813622", kind="slice", start=0, dur=6.6, count=6, lufs=-20),
    dict(out="shared/foot/ice", src="fs:452229", kind="slice", start=0, dur=27, count=6, lufs=-21),
    # Foley / interaction
    dict(out="shared/sfx/door", src="fs:344360", kind="slice", start=0, dur=7, count=2, lufs=-20, gap=0.8, maxlen=2.5),
    dict(out="shared/sfx/creak", src="fs:119837", kind="shot", start=0, dur=3.7, lufs=-24),
    dict(out="shared/sfx/creak_short", src="fs:377552", kind="shot", start=0, dur=0.95, lufs=-24),
    dict(out="shared/sfx/cloth", src="fs:128233", kind="slice", start=0, dur=8.5, count=4, lufs=-26, maxlen=0.9),
    dict(out="shared/ui/page", src="fs:136778", kind="shot", start=0, dur=2.0, lufs=-22),
    # Combat
    dict(out="shared/sfx/swing", src="fs:352719", kind="shot", start=0, dur=0.6, lufs=-20),
    dict(out="shared/sfx/swing_heavy", src="fs:60013", kind="shot", start=0, dur=0.45, lufs=-19),
    dict(out="shared/sfx/hit", src="fs:447922", kind="shot", start=0, dur=0.45, lufs=-17),
    # Echo / discovery
    dict(out="shared/sfx/echo_bowl", src="fs:48325", kind="shot", start=0, dur=12, lufs=-24),
    dict(out="shared/ui/discovery", src="fs:202017", kind="shot", start=0, dur=8, lufs=-24),
    # Villager voices: wordless hums and grunts cut from vocal takes; `rate` re-pitches (older/younger).
    dict(out="shared/voice/custodian", src="fs:170781", kind="slice", start=0, dur=39.8, count=5, gap=1.2, maxlen=1.3),
    dict(out="shared/voice/elder", src="fs:170777", kind="slice", start=0, dur=10.6, count=3, gap=1.2, maxlen=1.5, rate=0.86),
    dict(out="shared/voice/hunter", src="fs:427972", kind="slice", start=0, dur=16.3, count=4, gap=1.0, maxlen=1.0),
    dict(out="shared/voice/widow", src="fs:170766", kind="slice", start=0, dur=32.4, count=5, gap=1.2, maxlen=1.3),
    dict(out="shared/voice/child", src="fs:170767", kind="slice", start=0, dur=15.0, count=4, gap=1.0, maxlen=1.1, rate=1.3),
    # Music
    dict(out="nythvale/music/explore", src="oga:Long%20Winter_0.mp3", kind="music", lufs=-23),
    dict(out="nythvale/music/tension", src="oga:dark_ambient_drone_loop.flac", kind="music", lufs=-24, dur=150),
    dict(out="nythvale/music/sanctuary", src="oga:cold_silence.ogg", kind="music", lufs=-24, dur=180),
]


# OpenGameArt sources (licence read from each page's "License(s)" field at download).
OGA = {
    "Long%20Winter_0.mp3": ("Long Winter", "indieteur", "https://opengameart.org/content/long-winter"),
    "dark_ambient_drone_loop.flac": ("Dark Ambient Drone (loop)", "tsorthan-grove", "https://opengameart.org/content/dark-ambient-drone"),
    "cold_silence.ogg": ("Cold Silence", "eponasoft", "https://opengameart.org/content/cold-silence"),
}


def write_credits(dl, out, shipped):
    meta = {}
    for line in open(os.path.join(dl, "fs", "meta.jsonl")):
        m = json.loads(line); meta[f"fs:{m['id']}"] = m
    by_src = {}
    for s in shipped:
        by_src.setdefault(s["src"], []).append(s["file"])
    rows = []
    for r in RECIPES:
        if r["src"] not in by_src: continue
        if r["src"].startswith("fs:"):
            m = meta[r["src"]]
            if not m["cc0"]: raise SystemExit(f"{r['src']} is not CC0")
            name, creator, url = m["name"].split(" by ")[0], m["user"], m["url"]
        else:
            name, creator, url = OGA[r["src"][4:]]
        rows.append(f"| `{r['out']}` | {name} | {creator} | {url} | CC0 1.0 | None (credited anyway) | Yes | {len(by_src[r['src']])} |")
        by_src.pop(r["src"])
    open(os.path.join(out, "CREDITS.md"), "w").write(
        "# Audio credits and licence ledger\n\n"
        "Generated by `tools/audio/process.py` (D-56). Every file is a sourced recording; the pipeline only trims,\n"
        "loops, normalises, slices and encodes. All sources are **CC0 1.0** (public domain dedication), verified on\n"
        "each source page at download: redistribution inside a commercial browser game is permitted and no\n"
        "attribution is required; we credit the creators anyway.\n\n"
        "| Local file (stem; `_NN` = variants) | Asset | Creator | Source | Licence | Attribution required | Commercial redistribution OK | Files |\n"
        "|---|---|---|---|---|---|---|---|\n" + "\n".join(rows) + "\n")


def src_path(dl, src):
    kind, ref = src.split(":", 1)
    return os.path.join(dl, "fs", f"{ref}.mp3") if kind == "fs" else os.path.join(dl, "oga", ref)


def ff(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def pcm(path, start, dur):
    """Mono float envelope source: s16 mono samples."""
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", str(start), "-t", str(dur), "-i", path,
                          "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], check=True, capture_output=True).stdout
    return array.array("h", raw)


def onsets(samples, count, gap=0.28, maxlen=0.42):
    """Pick the `count` strongest transients at least `gap` s apart -> (start_s, len_s)."""
    hop = 441  # 10 ms
    env = [max(abs(x) for x in samples[i:i + hop]) for i in range(0, len(samples) - hop, hop)]
    rise = [max(0, env[i] - max(env[max(0, i - 5):i] or [0])) for i in range(len(env))]
    order = sorted(range(len(rise)), key=lambda i: -rise[i])
    picked = []
    for i in order:
        if all(abs(i - j) * 0.01 >= gap for j in picked):
            picked.append(i)
        if len(picked) == count:
            break
    out = []
    for i in sorted(picked):
        start = max(0, i * 0.01 - 0.02)
        nxt = min([j * 0.01 for j in picked if j > i] + [start + maxlen + 0.02])
        out.append((start, min(maxlen, nxt - start - 0.03)))
    return out


def loudnorm(lufs):
    return f"loudnorm=I={lufs}:TP=-2:LRA=11"


def peak_gain(path, start, dur, pre=""):
    """dB to bring a short clip's peak to -3 dBFS (loudnorm is unreliable under ~3 s)."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-ss", str(start), "-t", str(dur), "-i", path, "-af",
                        (pre + "," if pre else "") + "volumedetect", "-f", "null", "-"], capture_output=True, text=True)
    m = [l for l in r.stderr.splitlines() if "max_volume" in l]
    peak = float(m[0].split(":")[1].split()[0]) if m else 0.0
    return -3.0 - peak


def main(dl, out):
    shipped = []
    for r in RECIPES:
        p = src_path(dl, r["src"])
        if not os.path.exists(p):
            print("missing", r["src"], "->", r["out"]); continue
        dst = os.path.join(out, r["out"])
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        k = r["kind"]
        files = []
        if k in ("bed", "loop"):
            # Loop seam: crossfade the tail over the head (acrossfade of two cuts of the same take).
            ch = "2" if k == "bed" else "1"
            xf = 3.0
            s, d = r["start"], r["dur"]
            # Input 0 = the loop body, input 1 = the audio just after it. Output = crossfade(after → body head)
            # + rest of body: the last sample of the file runs straight into the first.
            ff("-ss", str(s), "-t", str(d), "-i", p, "-ss", str(s + d), "-t", str(xf), "-i", p, "-filter_complex",
               f"[0:a]asplit=2[b1][b2];[b1]atrim=0:{xf},asetpts=N/SR/TB[head];[b2]atrim=start={xf},asetpts=N/SR/TB[rest];"
               f"[1:a][head]acrossfade=d={xf}:c1=tri:c2=tri[seam];[seam][rest]concat=n=2:v=0:a=1,{loudnorm(r['lufs'])}[o]",
               "-map", "[o]", "-ac", ch, "-ar", str(SR), "-c:a", "libmp3lame", "-b:a", "112k" if ch == "2" else "80k", dst + ".mp3")
            files.append(dst + ".mp3")
        elif k == "shot":
            pre = f"silenceremove=start_periods=1:start_threshold=-50dB,afade=t=out:st={max(0, r['dur'] - 0.15)}:d=0.15"
            g = peak_gain(p, r["start"], r["dur"], pre)
            ff("-ss", str(r["start"]), "-t", str(r["dur"]), "-i", p, "-af", f"{pre},volume={g:.2f}dB",
               "-ac", "1", "-ar", str(SR), "-c:a", "libmp3lame", "-b:a", "96k", dst + ".mp3")
            files.append(dst + ".mp3")
        elif k == "slice":
            smp = pcm(p, r["start"], r["dur"])
            cuts = onsets(smp, r["count"], r.get("gap", 0.28), r.get("maxlen", 0.42))
            for n, (s, d) in enumerate(cuts, 1):
                f = f"{dst}_{n:02d}.mp3"
                pre = f"afade=t=in:d=0.004,afade=t=out:st={max(0, d - 0.06)}:d=0.06"
                g = peak_gain(p, r["start"] + s, d, pre)
                if "rate" in r: pre += f",asetrate={SR}*{r['rate']},aresample={SR}"
                ff("-ss", str(r["start"] + s), "-t", str(d), "-i", p, "-af", f"{pre},volume={g:.2f}dB",
                   "-ac", "1", "-ar", str(SR), "-c:a", "libmp3lame", "-b:a", "96k", f)
                files.append(f)
        elif k == "music":
            cut = ["-t", str(r["dur"])] if "dur" in r else []
            fades = f"afade=t=in:d=2,afade=t=out:st={r['dur'] - 8}:d=8," if "dur" in r else ""
            ff("-i", p, *cut, "-af", fades + loudnorm(r["lufs"]), "-ac", "2", "-ar", str(SR), "-c:a", "libmp3lame", "-b:a", "112k", dst + ".mp3")
            files.append(dst + ".mp3")
        for f in files:
            shipped.append({"file": os.path.relpath(f, out), "src": r["src"], "bytes": os.path.getsize(f)})
        print(f"{r['out']:32} {len(files)} file(s)")
    write_credits(dl, out, shipped)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
