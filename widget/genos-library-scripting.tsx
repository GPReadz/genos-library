// Geno's Library home-screen widget for the Scripting app (widget.tsx).
// Shows your covers side by side and keeps them in full color, even when the
// Home Screen is set to Clear or Tinted.
// The app fills in the values below when you copy this script from Settings.

import { HStack, Image, Script, Spacer, Text, VStack, Widget, ZStack, fetch } from "scripting"

const SUPABASE_URL = "__SUPABASE_URL__"
const SUPABASE_KEY = "__SUPABASE_KEY__"
const WIDGET_CODE = "__WIDGET_CODE__"
const APP_URL = "__APP_URL__"

// Colors follow the theme picked in the app (Settings → Theme); these are the Walnut Library defaults.
type Theme = { id?: string; top?: string; bottom?: string; card?: string; text?: string; muted?: string; accent?: string; image?: string; mascot?: string; label?: string; labelText?: string }
let T: Required<Pick<Theme, "top" | "bottom" | "card" | "text" | "muted" | "accent">> & Theme = { top: "#1d1611", bottom: "#14100d", card: "#241a12", text: "#f3ece2", muted: "#b4a796", accent: "#d8b36a" }
let ACCENT = T.accent
let MUTED = T.muted
let CARD = T.card

type Item = { title: string; sub?: string; cover?: string; color?: string; progress?: number }
type Snapshot = {
  reading?: Item[]
  watching?: Item[]
  tbrPicks?: Item[]
  albums?: Item[]
  listening?: Item[]
  tbrCount?: number
  readThisYear?: number
  goal?: number
  goalNote?: string
  theme?: Theme
}
type Slot = { label: string; item: Item | null; square: boolean; path: string | null }

async function loadSnapshot(): Promise<Snapshot | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_widget`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_secret: WIDGET_CODE })
    })
    if (!res.ok) return null
    const data = await res.json()
    return data && typeof data === "object" && !data.message ? data : null
  } catch (e) {
    return null
  }
}

function pickOne<T>(list?: T[]): T | null {
  return list && list.length ? list[Math.floor(Math.random() * list.length)] : null
}

// Covers are shrunk to widget size and saved where the widget can read them,
// so they load fast and stay within the widget's memory limit.
const CACHE = `${FileManager.appGroupDocumentsDirectory}/genos-library-covers`

function cacheName(url: string, w: number, h: number): string {
  const key = `${url}|${w}x${h}`
  let a = 5381, b = 52711
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i)
    a = ((a * 33) ^ c) >>> 0
    b = ((b * 33) ^ c) >>> 0
  }
  return `${CACHE}/${a.toString(36)}${b.toString(36)}.jpg`
}

async function coverFile(url: string | undefined, w: number, h: number, square: boolean, png = false): Promise<string | null> {
  if (!url) return null
  const pw = Math.round(w * 2), ph = Math.round((square ? w : h) * 2)
  const path = cacheName(url, pw, ph).replace(/\.jpg$/, png ? ".png" : ".jpg")
  try {
    if (!FileManager.existsSync(CACHE)) FileManager.createDirectorySync(CACHE, true)
    if (FileManager.existsSync(path)) return path
    const res = await fetch(String(url).replace(/^http:/, "https:"))
    if (!res.ok) return null
    const img = UIImage.fromData(await res.data())
    if (!img || !img.width || !img.height) return null
    // Crop to the frame's shape (covers fill the frame, album art stays square).
    const target = pw / ph
    let sw = img.width, sh = img.height
    if (sw / sh > target) sw = sh * target
    else sh = sw / target
    const small = img.renderedIn(
      { width: pw, height: ph },
      { position: { x: (img.width - sw) / 2, y: (img.height - sh) / 2 }, size: { width: sw, height: sh } }
    ) || img.preparingThumbnail({ width: pw, height: ph })
    const jpg = small && (png ? small.toPNGData() : small.toJPEGData(0.85))
    if (!jpg) return null
    FileManager.writeAsDataSync(path, jpg)
    return path
  } catch (e) {
    return null
  }
}

function slotsFor(data: Snapshot, count: number): { label: string; item: Item | null; square: boolean }[] {
  const reading = data.reading || []
  const watching = data.watching || []
  const slots: { label: string; item: Item | null; square: boolean }[] = []
  reading.slice(0, 2).forEach(b => slots.push({ label: "Reading", item: b, square: false }))
  if (!reading.length) slots.push({ label: "Reading", item: null, square: false })
  slots.push({ label: "Watching", item: watching[0] || null, square: false })
  const now = (data.listening || [])[0]
  const album = now || pickOne(data.albums)
  if (album) slots.push({ label: now ? "Listening" : "Spin next", item: album, square: true })
  return slots.slice(0, count)
}

// A thin Goodreads-style progress bar laid over the bottom of a book you're reading.
function ProgressBar({ pct, w }: { pct: number; w: number }) {
  const bw = Math.max(10, w - 10), fill = Math.max(3, Math.round(bw * Math.min(100, pct) / 100))
  const cap = { type: "capsule" } as any
  return <ZStack alignment="leading" frame={{ width: bw, height: 4 }} padding={{ bottom: 5 }}>
    <VStack frame={{ width: bw, height: 4 }} widgetBackground={{ style: "rgba(0,0,0,0.55)" as any, shape: cap }}><Spacer /></VStack>
    <VStack frame={{ width: fill, height: 4 }} widgetBackground={{ style: "#ffffff" as any, shape: cap }}><Spacer /></VStack>
  </ZStack>
}

function Cover({ slot, w, h }: { slot: Slot; w: number; h: number }) {
  const pct = slot.item && slot.label === "Reading" ? Number(slot.item.progress) || 0 : 0
  if (pct > 0) return <ZStack alignment="bottom" frame={{ width: w, height: h }}>
    <CoverArt slot={slot} w={w} h={h} />
    <ProgressBar pct={pct} w={w} />
  </ZStack>
  return <CoverArt slot={slot} w={w} h={h} />
}

function CoverArt({ slot, w, h }: { slot: Slot; w: number; h: number }) {
  const shape = { type: "rect", cornerRadius: 4 } as any
  if (slot.item && slot.path) {
    return <VStack frame={{ width: w, height: h }} widgetBackground={CARD}>
      <Image
        filePath={slot.path}
        resizable
        scaleToFit={slot.square}
        scaleToFill={!slot.square}
        widgetAccentedRenderingMode="fullColor"
        frame={{ width: w, height: slot.square ? w : h }}
        clipShape={shape}
      />
    </VStack>
  }
  // widgetBackground (not background) so Clear/Tinted Home Screens show the title instead of a white box.
  return <VStack
    frame={{ width: w, height: h }}
    widgetBackground={{ style: (slot.item ? (slot.item.color || "#7a6a5a") : CARD) as any, shape }}
    border={{ style: "rgba(255,255,255,0.35)" as any, width: 1 }}
    clipShape={shape}
  >
    <Spacer />
    <Text
      font={slot.item ? 11 : 9}
      fontWeight={slot.item ? "bold" : "regular"}
      foregroundStyle={slot.item ? "white" : MUTED}
      multilineTextAlignment="center"
      lineLimit={5}
     
      padding={4}
    >{slot.item ? slot.item.title : "Nothing yet"}</Text>
    <Spacer />
  </VStack>
}

function Label({ text }: { text: string }) {
  // On a picture background (River Otter's pond), labels sit on a small white tag so they stay readable.
  if (T.label) return <Text font={8} fontWeight="bold" foregroundStyle={(T.labelText || T.text) as any} lineLimit={1}
    padding={{ leading: 5, trailing: 5, top: 1, bottom: 1 }} widgetBackground={{ style: T.label as any, shape: { type: "capsule" } as any }}>{text.toUpperCase()}</Text>
  return <Text font={8} fontWeight="semibold" foregroundStyle={ACCENT} lineLimit={1}>{text.toUpperCase()}</Text>
}

function SlotView({ slot, w, h }: { slot: Slot; w: number; h: number }) {
  return <VStack spacing={3} alignment="leading">
    <Label text={slot.label === "Reading" && slot.item && Number(slot.item.progress) > 0 ? `Reading · ${Math.round(Number(slot.item.progress))}%` : slot.label} />
    <Cover slot={slot} w={w} h={h} />
  </VStack>
}

function Row({ slots, w, h, gap }: { slots: Slot[]; w: number; h: number; gap: number }) {
  return <HStack spacing={gap} alignment="top">
    {slots.map(s => <SlotView slot={s} w={w} h={h} />)}
  </HStack>
}

async function withCovers(list: { label: string; item: Item | null; square: boolean }[], w: number, h: number): Promise<Slot[]> {
  const paths = await Promise.all(list.map(s => coverFile(s.item?.cover, w, h, s.square)))
  return list.map((s, i) => ({ ...s, path: paths[i] }))
}

async function main() {
  const data = await loadSnapshot()
  const size = Widget.displaySize
  const family = Widget.family
  const pad = 12, gap = 14, labelH = 13
  if (data && data.theme) { T = { ...T, ...data.theme } as any; ACCENT = T.accent; MUTED = T.muted; CARD = T.card }
  const bg = { gradient: [{ color: T.top, location: 0 }, { color: T.bottom, location: 1 }], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } } as any
  // A picture background (the pond) sits behind everything; it keeps its colors on Clear and Tinted Home Screens too.
  const backPath = data && T.image ? await coverFile(T.image, size.width, size.height, false) : null
  const mascotPath = data && T.mascot && family === "systemLarge" ? await coverFile(T.mascot, 26, 24, false, true) : null
  const bgOr = backPath ? undefined as any : bg
  const Back = ({ children }: { children: any }) => backPath
    ? <ZStack widgetURL={APP_URL} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <Image filePath={backPath} resizable scaleToFill widgetAccentedRenderingMode="fullColor" frame={{ width: size.width, height: size.height }} />
        {children}
      </ZStack>
    : children

  if (!data) {
    Widget.present(<VStack padding={12} alignment="leading" widgetBackground={bg} widgetURL={APP_URL} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
      <Text font={14} fontWeight="bold" foregroundStyle="#f3ece2">Geno's Library</Text>
      <Text font={11} foregroundStyle={MUTED}>Open the app once, then copy the widget script again from Settings.</Text>
    </VStack>)
    return
  }

  const refresh = { policy: "after", date: new Date(Date.now() + 30 * 60 * 1000) } as any

  if (family === "systemSmall") {
    const coverH = size.height - pad * 2 - labelH
    const coverW = Math.round(coverH * 2 / 3)
    const r = (data.reading || [])[0] || null
    const [slot] = await withCovers([{ label: "Reading", item: r, square: false }], coverW, coverH)
    Widget.present(<Back><VStack widgetBackground={bgOr} widgetURL={APP_URL} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <SlotView slot={slot} w={coverW} h={coverH} />
    </VStack></Back>, refresh)
    return
  }

  if (family === "systemLarge") {
    const count = 4, g = 8
    const coverW = Math.floor((size.width - pad * 2 - g * (count - 1)) / count)
    const coverH = Math.min(Math.round(coverW * 1.5), Math.floor((size.height - 28 - 24 - 10 - 12 - labelH * 2) / 2))
    const w = Math.min(coverW, Math.round(coverH * 2 / 3))
    const top = slotsFor(data, count)
    const used = new Set(top.map(s => s.item && s.item.title))
    const rest = (data.tbrPicks || []).filter(b => !used.has(b.title)).sort(() => Math.random() - 0.5)
      .slice(0, count).map(b => ({ label: "On your TBR", item: b, square: false }))
    const [a, b] = await Promise.all([withCovers(top, w, coverH), withCovers(rest, w, coverH)])
    Widget.present(<Back><VStack spacing={10} padding={{ top: 14, bottom: 14, leading: pad, trailing: pad }} widgetBackground={bgOr} widgetURL={APP_URL} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "top" }}>
      <HStack spacing={6}>
        {mascotPath ? <Image filePath={mascotPath} resizable scaleToFit widgetAccentedRenderingMode="fullColor" frame={{ width: 26, height: 24 }} /> : null}
        <Text font={{ name: "Georgia", size: 17 }} foregroundStyle={(T.label ? T.labelText || T.text : T.text) as any}
          padding={T.label ? { leading: 8, trailing: 8, top: 2, bottom: 2 } : 0 as any}
          widgetBackground={T.label ? { style: T.label as any, shape: { type: "capsule" } as any } : undefined as any}>Geno's Library</Text>
        <Spacer />
        <Text font={10} foregroundStyle={(T.label ? T.labelText || T.text : MUTED) as any}
          padding={T.label ? { leading: 6, trailing: 6, top: 1, bottom: 1 } : 0 as any}
          widgetBackground={T.label ? { style: T.label as any, shape: { type: "capsule" } as any } : undefined as any}>{data.goal ? `${data.readThisYear || 0} of ${data.goal} read · ${data.tbrCount || 0} TBR` : `${data.tbrCount || 0} TBR · ${data.readThisYear || 0} read this year`}</Text>
      </HStack>
      <Row slots={a} w={w} h={coverH} gap={g} />
      {b.length ? <Row slots={b} w={w} h={coverH} gap={g} /> : <Spacer />}
      <Spacer />
    </VStack></Back>, refresh)
    return
  }

  // Medium: Reading · Watching · Spin next, side by side.
  const list = slotsFor(data, 4)
  const coverH0 = size.height - pad * 2 - labelH
  const coverW = Math.min(Math.round(coverH0 * 2 / 3), Math.floor((size.width - pad * 2 - gap * (list.length - 1)) / list.length))
  const coverH = Math.round(coverW * 1.5)
  const slots = await withCovers(list, coverW, coverH)
  Widget.present(<Back><HStack widgetBackground={bgOr} widgetURL={APP_URL} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
    <Spacer />
    <Row slots={slots} w={coverW} h={coverH} gap={gap} />
    <Spacer />
  </HStack></Back>, refresh)
}

// Only draw when running on the Home Screen. (Running this file directly in
// the app does nothing; run index.tsx instead.)
if (Script.env === "widget") main()
