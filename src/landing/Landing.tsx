// Public landing page for bikerspot.in, shown at "/" to visitors who aren't signed in (web only; the Android/iOS
// app goes straight to sign-in). Art direction: "Loud and flat" (design-taste-frontend skill, seed 1878118925).
// Idea: the yellow-topped highway milestone riders count down becomes the poster — the hero's shout, the list of
// real road distances from your city, and the footer's mark.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PHOTO_CREDITS } from '../data/photos'
import { CITIES, fmtTime, stonesFrom, type City } from './data'
import './landing.css'

const img = (f: string) => `/images/${f}`

/* ---------------- nav + hero ---------------- */

function Hero() {
  return (
    <header className="lp-hero" id="top">
      <nav className="lp-nav" aria-label="Main">
        <Link to="/" className="lp-wordmark">BikerSpot</Link>
        <div className="lp-nav__links">
          <a className="lp-link" href="#routes">Routes</a>
          <a className="lp-link" href="#questions">Questions</a>
          <Link className="lp-link" to="/login">Sign in</Link>
        </div>
      </nav>
      <h1 className="lp-hero__title lp-lines">
        <span className="lp-line"><span data-line style={{ '--i': 0 } as React.CSSProperties}>Ride the</span></span>
        <span className="lp-line"><span data-line style={{ '--i': 1 } as React.CSSProperties}>ghats</span></span>
      </h1>
      <figure className="lp-hero__photo" data-open>
        <img src={img('dest/raigad.jpg')} alt="The Nagarkhana gate of Raigad Fort against a clear sky" width={900} height={600} fetchPriority="high" />
      </figure>
      <div className="lp-hero__band">
        <p className="lp-hero__lead" data-load style={{ '--d': '420ms' } as React.CSSProperties}>
          BikerSpot is the free riding app for Pune, Mumbai and Nashik: the roads, the rides and the people on them.
        </p>
        <Link to="/register" className="lp-btn lp-btn--hero" data-load style={{ '--d': '480ms' } as React.CSSProperties}>Sign up free</Link>
      </div>
    </header>
  )
}

/* ---------------- intro statement ---------------- */

function Intro() {
  return (
    <section className="lp-intro" aria-labelledby="intro-h">
      <h2 id="intro-h" className="lp-intro__title" data-reveal>Saturday, 5 a.m.</h2>
      <p className="lp-intro__text" data-reveal>
        Half of Pune is asleep. The rest is fuelling up for Sinhagad
        <img className="lp-chip" src={img('dest/lonavala.jpg')} alt="Lonavala valley in the monsoon" width={900} height={600} loading="lazy" />
        and the Mulshi road
        <img className="lp-chip lp-chip--b" src={img('dest/tamhini.jpg')} alt="Mulshi lake below the Tamhini hills" width={900} height={675} loading="lazy" />.
        BikerSpot is for them.
      </p>
    </section>
  )
}

/* ---------------- the live thing: pick your city, read the stones ---------------- */

const FIELD: Record<City, string> = { pune: 'lp-f-yellow', mumbai: 'lp-f-grey', nashik: 'lp-f-orange' }

function CitySwitch({ city, setCity }: { city: City; setCity: (c: City) => void }) {
  const name = CITIES.find((c) => c.id === city)!.name
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const move = (dir: 1 | -1) => {
    const i = CITIES.findIndex((c) => c.id === city)
    const next = CITIES[(i + dir + CITIES.length) % CITIES.length]
    setCity(next.id)
    refs.current[CITIES.indexOf(next)]?.focus()
  }
  return (
    <section className={`lp-switch ${FIELD[city]}`} id="routes" aria-labelledby="switch-h">
      <div className="lp-switch__copy">
        <h2 id="switch-h" className="lp-h2" data-reveal>Ride out of <span className="lp-switch__city">{name}</span></h2>
        <p className="lp-switch__sub" data-reveal>Pick where you start. The milestones below change to that city’s nearest forts, ghats and waterfalls.</p>
      </div>
      <div className="lp-seg" data-ui role="radiogroup" aria-label="Starting city"
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); move(1) } if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); move(-1) } }}>
        {CITIES.map((c, i) => (
          <button key={c.id} ref={(el) => { refs.current[i] = el }} type="button" role="radio" aria-checked={city === c.id} tabIndex={city === c.id ? 0 : -1}
            className="lp-seg__opt" onClick={() => setCity(c.id)}>
            {c.name}
          </button>
        ))}
      </div>
    </section>
  )
}

function Stones({ city }: { city: City }) {
  const stones = useMemo(() => stonesFrom(city), [city])
  const name = CITIES.find((c) => c.id === city)!.name
  return (
    <section className="lp-stones" aria-labelledby="stones-h">
      <h2 id="stones-h" className="lp-stones__title">From {name}, by road</h2>
      <ol className="lp-stones__list" key={city}>
        {stones.map((s, i) => (
          <li key={s.id} className="lp-stone" style={{ '--i': i } as React.CSSProperties}>
            <Link to="/register" className="lp-stone__name">{s.label}</Link>
            <span className="lp-stone__fact"><span className="lp-num">{s.km} km</span> · {fmtTime(s.minutes)}</span>
          </li>
        ))}
      </ol>
      <p className="lp-stones__note">
        Road distance from the city centre on OpenStreetMap roads; times are engine time, no traffic, no chai stops.
        These are six of the 1,000 mapped routes you get with an account.
      </p>
    </section>
  )
}

/* ---------------- what you can do: the command list ---------------- */

const TOOLS = [
  { key: 'P', name: 'Plan a ride', text: 'Pick a start, a destination and how you like to ride; the rule-based planner lays out stops and timings.' },
  { key: 'M', name: 'Meet in the middle', text: 'Riding with a friend from another city? It finds a fair place to meet on the way.' },
  { key: 'R', name: 'Browse 1,000 routes', text: 'Mapped routes out of Pune, Mumbai and Nashik with real road distances and the season to ride them.' },
  { key: 'L', name: 'Log your rides', text: 'Keep every ride in one place. Kilometres, places and badges add up from your ride log.' },
  { key: 'S', name: 'Collect stamps', text: 'Each fort, ghat and beach you ride to goes into your Bike Passport.' },
  { key: 'C', name: 'Join a crew', text: 'Brand, model and riding-style communities, and private groups for your own gang.' },
  { key: 'B', name: 'Book a group tour', text: 'Weekend tours from organizers, with dates, seats left and the refund policy up front.' },
  { key: 'X', name: 'Make a ride poster', text: 'Turn a ride into a poster you can share.' },
]

function Tools() {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const shown = TOOLS.filter((t) => `${t.name} ${t.text}`.toLowerCase().includes(q.trim().toLowerCase()))
  const active = shown[Math.min(sel, shown.length - 1)]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey)) return
      const i = TOOLS.findIndex((x) => x.key === e.key.toUpperCase())
      if (i >= 0 && document.getElementById('tools')?.matches(':hover, :focus-within')) { setQ(''); setSel(i) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <section className="lp-tools" id="tools" aria-labelledby="tools-h">
      <h2 id="tools-h" className="lp-h2" data-reveal>Ride, log, repeat</h2>
      <div className="lp-cmd" data-ui>
        <input className="lp-cmd__input" type="search" placeholder="Find a tool" aria-label="Find a tool" value={q}
          onChange={(e) => { setQ(e.target.value); setSel(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, shown.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
          }} />
        <ul className="lp-cmd__list" role="listbox" aria-label="BikerSpot tools">
          {shown.map((t, i) => (
            <li key={t.key} role="option" aria-selected={t === active} className={`lp-cmd__row ${t === active ? 'is-on' : ''}`}
              onMouseEnter={() => setSel(i)} onClick={() => setSel(i)}>
              <span className="lp-cmd__name">{t.name}</span>
              <kbd className="lp-cmd__key">{t.key}</kbd>
              {t === active && <span className="lp-cmd__text">{t.text}</span>}
            </li>
          ))}
          {shown.length === 0 && <li className="lp-cmd__empty">Nothing called that yet.</li>}
        </ul>
      </div>
    </section>
  )
}

/* ---------------- places: wall of word tiles ---------------- */

type Tile = { kind: 'word' | 'photo'; big?: string; cap: string; src?: string; alt?: string; tone?: string }
const TILES: Tile[] = [
  { kind: 'word', big: 'Ghat', cap: 'Varandha, Malshej, Tamhini', tone: 'lp-t-black' },
  { kind: 'photo', src: 'dest/sinhagad.jpg', alt: 'The grassy ridge trail on Sinhagad', cap: 'Sinhagad' },
  { kind: 'word', big: 'Fort', cap: 'Raigad, Torna, Rajgad', tone: 'lp-t-orange' },
  { kind: 'word', big: '31', cap: 'km, Pune to Sinhagad', tone: 'lp-t-grey' },
  { kind: 'word', big: 'Dam', cap: 'Mulshi, Bhandardara, Gangapur', tone: 'lp-t-yellow' },
  { kind: 'photo', src: 'dest/bhandardara.jpg', alt: 'Bhandardara waterfall in full monsoon flow', cap: 'Bhandardara' },
  { kind: 'word', big: '1,000', cap: 'mapped routes', tone: 'lp-t-black' },
  { kind: 'word', big: 'Coast', cap: 'Alibag to Tarkarli', tone: 'lp-t-orange' },
  { kind: 'photo', src: 'dest/mahabaleshwar.jpg', alt: 'The cliffs at Arthur’s Seat, Mahabaleshwar', cap: 'Mahabaleshwar' },
  { kind: 'word', big: 'Chai', cap: 'the stop that matters', tone: 'lp-t-grey' },
  { kind: 'word', big: '3', cap: 'cities to start from', tone: 'lp-t-yellow' },
  { kind: 'photo', src: 'dest/harihareshwar.jpg', alt: 'Sunset over the rocks at Harihareshwar', cap: 'Harihareshwar' },
]

function Places() {
  return (
    <section className="lp-places" aria-labelledby="places-h">
      <h2 id="places-h" className="lp-h2 lp-places__title" data-reveal>Where Sunday goes</h2>
      <ul className="lp-tiles">
        {TILES.map((t, i) => (
          <li key={i} className={`lp-tile ${t.kind === 'photo' ? 'lp-tile--photo' : t.tone}`} data-reveal style={{ '--i': i % 4 } as React.CSSProperties}>
            {t.kind === 'photo'
              ? <img src={img(t.src!)} alt={t.alt} width={900} height={600} loading="lazy" />
              : <span className="lp-tile__big">{t.big}</span>}
            <span className="lp-tile__cap">{t.cap}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------------- FAQ: index cards ---------------- */

const FAQ = [
  { tab: 'Price', q: 'Is BikerSpot free?', a: 'Yes. Your account, the planner, the route library, communities and your ride log cost nothing. Group tours are priced by their organizers; checkout is still a test version, so no money moves yet.' },
  { tab: 'Cities', q: 'Where can I ride from?', a: 'Routes start from Pune, Mumbai and Nashik and run out to the Sahyadri ghats, forts, dams and the Konkan coast. Anyone can join the community, wherever they ride.' },
  { tab: 'Phone', q: 'Is there an app?', a: 'Use it in any browser at bikerspot.in, on your phone or laptop. An Android app is being tested; iPhone comes after.' },
  { tab: 'Tours', q: 'Who runs the group tours?', a: 'Riders and clubs who open an organizer profile. Organizers BikerSpot has checked carry a Verified badge. Read each ride’s details and cancellation policy before you book.' },
  { tab: 'Privacy', q: 'Who sees my rides?', a: 'You choose for every ride: public, followers only, or just you. Your garage, highlights and photos follow the visibility you set on your profile.' },
  { tab: 'Planner', q: 'Is the planner AI?', a: 'No. It is a rule-based planner working from a road-distance map built on OpenStreetMap. Times are engine estimates without traffic, so add your chai stops.' },
]
const CARD = ['lp-t-yellow', 'lp-t-orange', 'lp-t-grey']

function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <section className="lp-faq" id="questions" aria-labelledby="faq-h">
      <h2 id="faq-h" className="lp-h2" data-reveal>Asked at the chai stop</h2>
      <div className="lp-cards">
        {FAQ.map((f, i) => (
          <div key={f.tab} className={`lp-card ${CARD[i % 3]} ${open === i ? 'is-open' : ''}`} style={{ '--i': i, zIndex: i + 1 } as React.CSSProperties}>
            <span className="lp-card__tab" aria-hidden>{f.tab}</span>
            <h3 className="lp-card__q">
              <button type="button" aria-expanded={open === i} aria-controls={`faq-${i}`} id={`faq-q-${i}`} onClick={() => setOpen(i)}>{f.q}</button>
            </h3>
            <div className="lp-card__a" id={`faq-${i}`} role="region" aria-labelledby={`faq-q-${i}`} hidden={open !== i}>
              <p>{f.a}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ---------------- closing question + footer ---------------- */

function Cta() {
  return (
    <section className="lp-cta" aria-labelledby="cta-h">
      <h2 id="cta-h" className="lp-cta__q">
        <span className="lp-cta__l1">Who’s in</span>
        <span className="lp-cta__l2">Sunday?</span>
      </h2>
      <div className="lp-cta__mid">
        <div className="lp-cta__row">
          <Link to="/register" className="lp-btn lp-btn--yellow">Sign up free</Link>
          <span className="lp-cta__or">or</span>
          <Link to="/login" className="lp-btn lp-btn--white">Sign in</Link>
        </div>
        <p className="lp-cta__note">Email and password, nothing else. You’ll set up your rider profile right after.</p>
      </div>
    </section>
  )
}

const USED = ['dest/raigad.jpg', 'dest/lonavala.jpg', 'dest/tamhini.jpg', 'dest/sinhagad.jpg', 'dest/bhandardara.jpg', 'dest/mahabaleshwar.jpg', 'dest/harihareshwar.jpg']
const MARK = [
  { l: 'B', h: 78 }, { l: 'I', h: 92 }, { l: 'K', h: 64 }, { l: 'E', h: 100 }, { l: 'R', h: 70 },
  { l: 'S', h: 88 }, { l: 'P', h: 60 }, { l: 'O', h: 96 }, { l: 'T', h: 74 },
]

function Footer() {
  const credits = PHOTO_CREDITS.filter((c) => USED.includes(c.file))
  return (
    <footer className="lp-foot">
      <div className="lp-mark" role="img" aria-label="BikerSpot">
        {MARK.map((m, i) => (
          <span key={i} className="lp-mark__stone" style={{ height: `${m.h}%` }} aria-hidden><span>{m.l}</span></span>
        ))}
      </div>
      <div className="lp-foot__grid">
        <nav className="lp-foot__col" aria-label="Ride"><h3>Ride</h3><a href="#routes">Routes</a><a href="#tools">Planner</a><Link to="/register">Group tours</Link></nav>
        <nav className="lp-foot__col" aria-label="Community"><h3>Community</h3><Link to="/register">Crews</Link><Link to="/register">Bike Passport</Link><a href="#questions">Questions</a></nav>
        <nav className="lp-foot__col" aria-label="Account"><h3>Account</h3><Link to="/register">Sign up</Link><Link to="/login">Sign in</Link><Link to="/forgot-password">Forgot password</Link></nav>
        <div className="lp-foot__contact">
          <p>bikerspot.in</p>
          <p>Made for riders who start from Pune, Mumbai and Nashik.</p>
        </div>
      </div>
      <p className="lp-foot__credits">
        Photographs from Wikimedia Commons:{' '}
        {credits.map((c, i) => (
          <span key={c.file}>
            {c.page ? <a href={c.page} target="_blank" rel="noreferrer">{c.title.replace(/\.(jpe?g|png)$/i, '')}</a> : c.title} by {c.artist} ({c.license}){i < credits.length - 1 ? '; ' : '.'}
          </span>
        ))}
      </p>
      <div className="lp-foot__last">
        <span>© {new Date().getFullYear()} BikerSpot</span>
        <a href="#top" className="lp-btn lp-btn--small">Back to top</a>
      </div>
    </footer>
  )
}

/* ---------------- page ---------------- */

export default function Landing() {
  const [city, setCity] = useState<City>('pune')
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current!
    el.classList.add('js')
    // The app shell paints the page in its own ground colour; the poster sits on white.
    const prev = document.body.style.background
    document.body.style.background = '#ffffff'
    document.title = 'BikerSpot — ride the Sahyadri ghats from Pune, Mumbai and Nashik'
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.1 })
    el.querySelectorAll('[data-reveal]').forEach((n) => io.observe(n))
    return () => { io.disconnect(); document.title = 'BikerSpot'; document.body.style.background = prev }
  }, [])
  return (
    <div className="lp" ref={root}>
      <Hero />
      <main>
        <Intro />
        <CitySwitch city={city} setCity={setCity} />
        <Stones city={city} />
        <Tools />
        <Places />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </div>
  )
}
