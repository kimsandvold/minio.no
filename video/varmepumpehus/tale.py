# Talen (edge-tts, nb-NO-FinnNeural) per segment, med tidspunkt for hvert ord:
#   uv run --with edge-tts python tale.py     → tale/<format>-<id>.mp3 og tale/ord.json
# Slett en mp3 for å lage den på nytt. Varigheten leses av siste ord, ikke av fila.
import asyncio, json
from pathlib import Path
import edge_tts

HER = Path(__file__).parent
UT = HER / "tale"; UT.mkdir(exist_ok=True)
STEMME, TEMPO = "nb-NO-FinnNeural", {"bred": "+0%", "reel": "+4%"}

async def lag(fmt, seg):
    fil = UT / f"{fmt}-{seg['id']}.mp3"
    for forsok in range(8):
        try:
            lyd, ord_ = b"", []
            async for c in edge_tts.Communicate(seg["tale"], STEMME, rate=TEMPO[fmt], boundary="WordBoundary").stream():
                if c["type"] == "audio": lyd += c["data"]
                elif c["type"] == "WordBoundary":
                    ord_.append([c["text"], round(c["offset"] / 1e7, 3), round((c["offset"] + c["duration"]) / 1e7, 3)])
            if len(lyd) > 2000 and ord_:
                fil.write_bytes(lyd); return ord_
        except Exception as e:
            print(f"  {seg['id']}: forsøk {forsok + 1} feilet ({type(e).__name__})", flush=True)
        await asyncio.sleep(3 + forsok * 2)
    raise SystemExit(f"Fikk ikke tale for {seg['id']}")

async def main():
    of = UT / "ord.json"
    alle = json.loads(of.read_text()) if of.exists() else {}
    ko = asyncio.Semaphore(4)
    async def en(fmt, seg):
        n = f"{fmt}-{seg['id']}"
        if n in alle and alle[n]["tale"] == seg["tale"] and (UT / f"{n}.mp3").exists(): return
        async with ko:
            ord_ = await lag(fmt, seg)
        alle[n] = {"tale": seg["tale"], "ord": ord_}
        of.write_text(json.dumps(alle, ensure_ascii=False, indent=1))
        print(n, ord_[-1][2], flush=True)
    await asyncio.gather(*(en(f, s) for f, ss in json.loads((HER / "tale.json").read_text()).items() for s in ss))

asyncio.run(main())
