import { describe, expect, it, vi } from "vitest";
import { Hub } from "../server/hub";
import { diffViews, type GameEvent } from "../src/ui/events";
import type { ClientMessage, RoomView, ServerMessage } from "../src/net/protocol";

/** Main satu ronde dan catat kejadian yang dilihat tiap orang. */
function watch() {
  const hub = new Hub();
  const person = () => {
    let view: RoomView | null = null;
    const events: GameEvent[] = [];
    const link = hub.connect({
      send(text) {
        const m = JSON.parse(text) as ServerMessage;
        if (m.t !== "state") return;
        events.push(...diffViews(view, m.view));
        view = m.view;
      },
      close() {},
    });
    return {
      events,
      say: (m: ClientMessage) => link.receive(JSON.stringify(m)),
      get view() {
        return view!;
      },
      types: () => events.map((e) => e.t),
    };
  };
  const bandar = person();
  const budi = person();
  bandar.say({ t: "create", name: "Izzi", config: { x1: 1000, bandarCoins: 20000, pemainCoins: 8000 } });
  budi.say({ t: "join", code: bandar.view.code, name: "Budi" });
  return { bandar, budi };
}

describe("kejadian untuk suara dan animasi", () => {
  it("satu ronde menghasilkan kejadian yang urut untuk tiap orang", () => {
    vi.useFakeTimers();
    const { bandar, budi } = watch();
    expect(bandar.types()).toEqual(["masuk"]);
    bandar.say({ t: "start" });
    budi.say({ t: "pick", portion: 0 });
    bandar.say({ t: "stand" });
    budi.say({ t: "stand" });
    bandar.say({ t: "reveal" });
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();

    expect(budi.types().filter((t) => t !== "hasil" && t !== "koin")).toEqual([
      "kocok", "porsi", "porsi", "sudah", "giliranmu", "sudah", "buka", "buka",
    ]);
    expect(budi.types().filter((t) => t === "hasil" || t === "koin")).toEqual(["koin", "hasil"]);
    const delta = budi.view.seats[1]!.delta!;
    const coin = budi.events.find((e) => e.t === "koin")!;
    expect(coin).toMatchObject(delta > 0 ? { to: budi.view.you } : { from: budi.view.you });
    expect(bandar.events.find((e) => e.t === "hasil")).toEqual({ t: "hasil", delta: -delta });
  });

  it("memuat ulang halaman tidak memutar ulang kejadian lama", () => {
    const { bandar } = watch();
    expect(diffViews(null, bandar.view)).toEqual([]);
  });

  it("orang lain tidak mendapat tanda apa pun saat seseorang lewat 30", () => {
    for (let i = 0; i < 40; i++) {
      const { bandar, budi } = watch();
      bandar.say({ t: "start" });
      budi.say({ t: "pick", portion: 0 });
      const start = budi.events.length;
      while (bandar.view.can.draw) bandar.say({ t: "draw" });
      const seen = budi.events.slice(start).filter((e) => e.t !== "sudah" && e.t !== "giliranmu");
      expect(seen.every((e) => e.t === "ambil" && Object.keys(e).length === 2)).toBe(true);
      bandar.say({ t: "leave" });
    }
  });
});
