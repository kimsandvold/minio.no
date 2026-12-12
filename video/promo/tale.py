# Lager talen (edge-tts, nb-NO-FinnNeural) per segment + tidsfil.
#   uv run --with edge-tts python tale.py   → promo/tale/<id>.mp3 og promo/tale/tider.json
import asyncio, json, subprocess, sys
from pathlib import Path
import edge_tts

HER = Path(__file__).parent
UT = HER / "tale"; UT.mkdir(exist_ok=True)
FFPROBE = sys.argv[1] if len(sys.argv) > 1 else "ffprobe"
STEMME, TEMPO = "nb-NO-FinnNeural", "-6%"

async def lag(seg):
    fil = UT / f"{seg['id']}.mp3"
    for forsok in range(8):
        try:
            await edge_tts.Communicate(seg["tale"], STEMME, rate=TEMPO).save(str(fil))
            if fil.stat().st_size > 2000:
                return fil
        except Exception as e:
            print(f"  {seg['id']}: forsøk {forsok + 1} feilet ({type(e).__name__})", flush=True)
        await asyncio.sleep(3 + forsok * 2)
    raise SystemExit(f"Fikk ikke tale for {seg['id']}")

async def main():
    tider = {}
    for seg in json.loads((HER / "tale.json").read_text()):
        fil = UT / f"{seg['id']}.mp3"
        if not fil.exists(): fil = await lag(seg)
        d = float(subprocess.check_output([FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(fil)]))
        tider[seg["id"]] = round(d, 3)
        print(f"{seg['id']}: {d:.2f} s", flush=True)
    (UT / "tider.json").write_text(json.dumps(tider, indent=2))

asyncio.run(main())
