import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'

type Item = { id: string | number; name: string; category: string; qty: number; unit: string; min: number; location: string; favorite: boolean; notes?: string; updated: string }
type ListItem = { id: string | number; name: string; qty: number; unit: string; itemId?: string | number; note?: string }
type Tab = 'home' | 'stock' | 'list'

const icons = { home: '⌂', stock: '▦', list: '✓', plus: '+', search: '⌕', star: '★', more: '•••', back: '‹' }

function uid() { return crypto.randomUUID() }
function low(item: Item) { return item.qty <= item.min }

export default function App() {
  if (!supabase) return <SetupRequired />
  return <CloudGate />
}

function SetupRequired() {
  return <main className="app-shell"><header className="topbar"><div className="brand"><span className="brand-mark">▤</span><span>TruckStock</span></div></header><section className="setup-card"><p className="eyebrow">SETUP REQUIRED</p><h1>Connect your team account</h1><p>Add the Supabase project URL and publishable key to the app’s environment settings, then restart TruckStock. Inventory access stays locked until authentication is configured.</p></section></main>
}

function CloudGate() {
  const [user, setUser] = useState<any>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => { supabase!.auth.getUser().then(({ data }) => { setUser(data.user ?? null); setReady(true) }); const { data: { subscription } } = supabase!.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null)); return () => subscription.unsubscribe() }, [])
  if (!ready) return <main className="app-shell"><div className="empty">Loading your truck stock…</div></main>
  if (!user) return <SignIn />
  const displayName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Technician'
  return <InventoryApp key={user.id} userId={user.id} userEmail={user.email || ''} userName={displayName} />
}

function SignIn() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [fullName, setFullName] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setMessage(''); const result = mode === 'signin' ? await supabase!.auth.signInWithPassword({ email, password }) : await supabase!.auth.signUp({ email, password, options: { data: { full_name: fullName.trim() } } }); setBusy(false); setMessage(result.error?.message || (mode === 'signup' ? 'Account created. Check your email if confirmation is required.' : 'Signed in.')) }
  return <main className="app-shell auth-page"><header className="topbar"><div className="brand"><span className="brand-mark">▤</span><span>TruckStock</span></div></header><form className="form-sheet auth-card" onSubmit={submit}><p className="eyebrow">TECHNICIAN ACCESS</p><h2>{mode === 'signin' ? 'Welcome back' : 'Join the team'}</h2><p className="location">Sign in to access the inventory assigned to your vehicle.</p>{mode === 'signup' && <label>Full name<input required autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="e.g. Jordan Davis" /></label>}<label>Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label><label>Password<input required type="password" minLength={6} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} /></label>{message && <p className="auth-message">{message}</p>}<button className="primary-button" disabled={busy} type="submit">{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</button><button className="text-button auth-toggle" type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setMessage('') }}>{mode === 'signin' ? 'New technician? Create an account' : 'Already have an account? Sign in'}</button></form></main>
}

function InventoryApp({ userId, userEmail, userName }: { userId: string; userEmail: string; userName: string }) {
  const [items, setItems] = useState<Item[]>(() => JSON.parse(localStorage.getItem(`truckstock-items:${userId}`) || 'null') || [])
  const [list, setList] = useState<ListItem[]>(() => JSON.parse(localStorage.getItem(`truckstock-list:${userId}`) || 'null') || [])
  const [tab, setTab] = useState<Tab>('home')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [showForm, setShowForm] = useState(false)
  const [showListForm, setShowListForm] = useState(false)
  const [active, setActive] = useState<Item | null>(null)
  const [toast, setToast] = useState('')
  const [undo, setUndo] = useState<null | (() => void)>(null)
  const synced = useRef(false)
  useEffect(() => localStorage.setItem(`truckstock-items:${userId}`, JSON.stringify(items)), [items, userId])
  useEffect(() => localStorage.setItem(`truckstock-list:${userId}`, JSON.stringify(list)), [list, userId])
  useEffect(() => { if (!userId) return; (async () => { const [{ data: cloudItems }, { data: cloudList }] = await Promise.all([supabase!.from('inventory_items').select('*').order('created_at', { ascending: false }), supabase!.from('shopping_list_items').select('*').order('created_at')]); if (cloudItems) setItems(cloudItems as Item[]); if (cloudList) setList(cloudList.map((entry: any) => ({ ...entry, itemId: entry.item_id })) as ListItem[]); synced.current = true })() }, [userId])
  useEffect(() => { if (!synced.current || !items.length) return; supabase!.from('inventory_items').upsert(items.map(({ id, ...item }) => ({ ...item, id, user_id: userId }))) }, [items, userId])
  useEffect(() => { if (!synced.current || !list.length) return; supabase!.from('shopping_list_items').upsert(list.map(({ id, itemId, ...item }) => ({ ...item, id, item_id: itemId || null, user_id: userId }))) }, [list, userId])
  const lows = items.filter(low)
  const favorites = items.filter(i => i.favorite)
  const categories = ['All', ...Array.from(new Set(items.map(i => i.category)))]
  const shown = useMemo(() => items.filter(i => (filter === 'All' || i.category === filter) && i.name.toLowerCase().includes(search.toLowerCase())), [items, filter, search])
  const notify = (message: string, revert?: () => void) => { setToast(message); setUndo(() => revert || null); window.setTimeout(() => { setToast(''); setUndo(null) }, 4200) }
  const changeQty = (id: Item['id'], delta: number) => {
    const previous = items
    setItems(current => current.map(i => i.id === id ? { ...i, qty: Math.max(0, i.qty + delta), updated: 'Just now' } : i))
    notify(delta > 0 ? 'Stock increased' : 'Stock used', () => setItems(previous))
  }
  const addToList = (item: Item) => {
    if (list.some(x => x.itemId === item.id)) { notify('Already on your warehouse list'); return }
    setList(current => [...current, { id: uid(), name: item.name, qty: Math.max(item.min * 2 - item.qty, 1), unit: item.unit, itemId: item.id }])
    notify('Added to warehouse list')
  }
  const receive = (entry: ListItem) => {
    setItems(current => entry.itemId ? current.map(i => i.id === entry.itemId ? { ...i, qty: i.qty + entry.qty, updated: 'Restocked just now' } : i) : current)
    setList(current => current.filter(x => x.id !== entry.id))
    supabase!.from('shopping_list_items').delete().eq('id', entry.id)
    notify('Marked as picked up')
  }
  const deleteItem = (item: Item) => {
    if (!window.confirm(`Delete ${item.name} from truck stock?`)) return
    const previousItems = items, previousList = list
    setItems(current => current.filter(i => i.id !== item.id))
    setList(current => current.filter(entry => entry.itemId !== item.id))
    if (userId) { supabase!.from('inventory_items').delete().eq('id', item.id); supabase!.from('shopping_list_items').delete().eq('item_id', item.id) }
    setActive(null)
    notify('Item deleted', () => { setItems(previousItems); setList(previousList) })
  }
  return <main className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">▤</span><span>TruckStock</span></div><button className="avatar" aria-label="Sign out" title={`${userEmail} · Sign out`} onClick={() => supabase!.auth.signOut()}>{userName.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}</button></header>
    {tab === 'home' && <Home name={userName} lows={lows} favorites={favorites} list={list} onTab={setTab} onQty={changeQty} onAddList={addToList} onOpen={setActive} />}
    {tab === 'stock' && <Stock items={shown} categories={categories} search={search} filter={filter} setSearch={setSearch} setFilter={setFilter} onQty={changeQty} onOpen={setActive} onAdd={() => setShowForm(true)} />}
    {tab === 'list' && <Warehouse list={list} onReceive={receive} onAdd={() => setShowListForm(true)} />}
    <button className="fab" aria-label="Add inventory item" onClick={() => setShowForm(true)}>{icons.plus}</button>
    <nav className="bottom-nav">{([['home', icons.home, 'Home'], ['stock', icons.stock, 'Stock'], ['list', icons.list, `List${list.length ? ` (${list.length})` : ''}`]] as [Tab,string,string][]).map(([key, icon, label]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}><span>{icon}</span>{label}</button>)}</nav>
    {active && <Detail item={items.find(i => i.id === active.id)!} onClose={() => setActive(null)} onQty={changeQty} onList={addToList} onDelete={deleteItem} onToggle={() => setItems(c => c.map(i => i.id === active.id ? {...i, favorite: !i.favorite} : i))} />}
    {showForm && <ItemForm onClose={() => setShowForm(false)} onSave={item => { setItems(c => [{...item, id: uid(), updated: 'Just now'}, ...c]); setShowForm(false); notify('Item added to truck stock') }} />}
    {showListForm && <ListForm onClose={() => setShowListForm(false)} onSave={entry => { setList(c => [...c, {...entry, id: uid()}]); setShowListForm(false); notify('Added to warehouse list') }} />}
    {toast && <div className="toast">{toast}{undo && <button onClick={() => { undo(); setToast(''); setUndo(null) }}>Undo</button>}</div>}
  </main>
}

function Home({ name, lows, favorites, list, onTab, onQty, onAddList, onOpen }: any) { const today = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase(); return <section className="page home-page">
  <div className="welcome"><div><p className="eyebrow">{today}</p><h1>Ready for the road,<br/><em>{name}.</em></h1></div><span className="sun">☀</span></div>
  <div className="summary-grid"><button className="summary-card alert" onClick={() => onTab('stock')}><span className="summary-icon">↓</span><strong>{lows.length}</strong><small>Need attention</small></button><button className="summary-card" onClick={() => onTab('list')}><span className="summary-icon">☷</span><strong>{list.length}</strong><small>On warehouse list</small></button></div>
  <section className="section-head"><div><p className="eyebrow">QUICK GRAB</p><h2>Favorites</h2></div><button className="text-button" onClick={() => onTab('stock')}>View all</button></section>
  <div className="favorites">{favorites.map((item: Item) => <div className="favorite-card" key={item.id} onClick={() => onOpen(item)}><span className="fav-icon">{item.category === 'Safety' ? '◈' : item.category === 'Valves' ? '◉' : '◇'}</span><strong>{item.name}</strong><small>{item.qty} {item.unit} · {item.location}</small><div className="qty-control" onClick={e => e.stopPropagation()}><button onClick={() => onQty(item.id, -1)}>−</button><b>{item.qty}</b><button onClick={() => onQty(item.id, 1)}>+</button></div></div>)}</div>
  <section className="section-head"><div><p className="eyebrow">RESTOCK</p><h2>Needs attention</h2></div>{lows.length > 2 && <button className="text-button" onClick={() => onTab('stock')}>See all</button>}</section>
  {lows.slice(0, 2).map((item: Item) => <div className="attention-row" key={item.id}><div className="item-symbol">!</div><div><strong>{item.name}</strong><small>{item.qty} {item.unit} on hand · min {item.min}</small></div><button className="add-list" onClick={() => onAddList(item)}>+ List</button></div>)}
</section> }

function Stock({ items, categories, search, filter, setSearch, setFilter, onQty, onOpen, onAdd }: any) { return <section className="page"><div className="page-title"><div><p className="eyebrow">YOUR VEHICLE</p><h1>Truck stock</h1></div><button className="icon-button" onClick={onAdd}>+</button></div><label className="search"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search supplies" /></label><div className="chips">{categories.map((c: string) => <button key={c} className={filter === c ? 'selected' : ''} onClick={() => setFilter(c)}>{c}</button>)}</div><div className="stock-meta"><span>{items.length} items</span><span>Sort: <b>Recent</b>⌄</span></div><div className="stock-list">{items.map((item: Item) => <article className="stock-row" key={item.id} onClick={() => onOpen(item)}><div className="category-dot">{item.category[0]}</div><div className="stock-copy"><div><strong>{item.name}</strong>{item.favorite && <span className="mini-star">★</span>}</div><small>{item.category} · {item.location}</small></div><div className="stock-end"><span className={low(item) ? 'low-pill' : 'qty-text'}>{item.qty} {item.unit}</span><div className="mini-step" onClick={e => e.stopPropagation()}><button onClick={() => onQty(item.id, -1)}>−</button><button onClick={() => onQty(item.id, 1)}>+</button></div></div></article>)}</div>{!items.length && <div className="empty">No supplies found.<button onClick={onAdd}>Add your first item</button></div>}</section> }

function Warehouse({ list, onReceive, onAdd }: any) { return <section className="page"><div className="page-title"><div><p className="eyebrow">NEXT WAREHOUSE RUN</p><h1>Shopping list</h1></div><button className="icon-button" onClick={onAdd}>+</button></div><div className="warehouse-note"><span>▣</span><div><strong>Keep your truck ready</strong><small>Tap an item when you’ve picked it up.</small></div></div>{list.length ? <div className="list-items">{list.map((entry: ListItem) => <button className="list-row" key={entry.id} onClick={() => onReceive(entry)}><span className="check-circle">✓</span><span><strong>{entry.name}</strong><small>Pick up {entry.qty} {entry.unit}{entry.note ? ` · ${entry.note}` : ''}</small></span><span className="chev">›</span></button>)}</div> : <div className="empty warehouse-empty"><span>☷</span><h2>List is clear</h2><p>Add supplies manually or from low-stock alerts.</p><button onClick={onAdd}>Add to list</button></div>}</section> }

function Detail({ item, onClose, onQty, onList, onDelete, onToggle }: any) { return <div className="overlay"><section className="detail-sheet"><button className="back" onClick={onClose}>‹ Back</button><div className="detail-icon">{item.category[0]}</div><div className="detail-title"><div><p className="eyebrow">{item.category}</p><h2>{item.name}</h2></div><button className={item.favorite ? 'star active-star' : 'star'} onClick={onToggle}>★</button></div><p className="location">⌖ {item.location || 'No location set'}</p><div className="hero-qty"><button onClick={() => onQty(item.id, -1)}>−</button><strong>{item.qty}<small>{item.unit}</small></strong><button onClick={() => onQty(item.id, 1)}>+</button></div><div className={low(item) ? 'low-callout' : 'good-callout'}><span>{low(item) ? '!' : '✓'}</span><div><strong>{low(item) ? 'Running low' : 'Stock looks good'}</strong><small>Minimum level: {item.min} {item.unit}</small></div></div>{item.notes && <p className="notes">{item.notes}</p>}<button className="primary-button" onClick={() => onList(item)}>+ Add to warehouse list</button><button className="delete-button" onClick={() => onDelete(item)}>Delete this stock item</button></section></div> }

function ItemForm({ onClose, onSave }: { onClose: () => void; onSave: (item: Omit<Item, 'id'|'updated'>) => void }) { const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); onSave({ name: String(f.get('name')), category: String(f.get('category')) || 'Other', qty: Number(f.get('qty')), unit: String(f.get('unit')) || 'ea', min: Number(f.get('min')), location: String(f.get('location')), notes: String(f.get('notes')), favorite: false }) }; return <div className="overlay"><form className="form-sheet" onSubmit={submit}><div className="form-head"><h2>Add supply</h2><button type="button" onClick={onClose}>×</button></div><label>Supply name<input name="name" required placeholder="e.g. 3/4 in. PVC elbow" autoFocus/></label><div className="form-grid"><label>Quantity<input name="qty" required type="number" min="0" defaultValue="1"/></label><label>Unit<input name="unit" defaultValue="ea"/></label></div><div className="form-grid"><label>Category<input name="category" placeholder="Fittings"/></label><label>Minimum<input name="min" type="number" min="0" defaultValue="0"/></label></div><label>Truck location<input name="location" placeholder="e.g. Bin B3"/></label><label>Notes (optional)<textarea name="notes" placeholder="Details for next time"/></label><button className="primary-button" type="submit">Add to truck stock</button></form></div> }

function ListForm({ onClose, onSave }: { onClose: () => void; onSave: (item: Omit<ListItem, 'id'>) => void }) { const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); onSave({name: String(f.get('name')), qty: Number(f.get('qty')), unit: String(f.get('unit')) || 'ea', note: String(f.get('note'))})}; return <div className="overlay"><form className="form-sheet" onSubmit={submit}><div className="form-head"><h2>Add to list</h2><button type="button" onClick={onClose}>×</button></div><label>Supply name<input name="name" required placeholder="What do you need?" autoFocus/></label><div className="form-grid"><label>Quantity<input name="qty" required type="number" min="1" defaultValue="1"/></label><label>Unit<input name="unit" defaultValue="ea"/></label></div><label>Note (optional)<textarea name="note" placeholder="Preferred size or brand"/></label><button className="primary-button" type="submit">Add to warehouse list</button></form></div> }
