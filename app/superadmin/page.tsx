'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Restaurant = { id: string; name: string; slug: string; phone: string | null; address: string | null; is_active: boolean; created_at: string };
type Order = { id: string; restaurant_id: string; status: string; total_xaf: number; payment_status: string; created_at: string };
type Staff = { id: string; restaurant_id: string; role: string; full_name: string | null };

const money = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' FCFA';

export default function SuperAdminPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [userId, setUserId] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '', phone: '', address: '' });
  const [managerRestaurantId, setManagerRestaurantId] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerSaving, setManagerSaving] = useState(false);
  const [managerCredentials, setManagerCredentials] = useState<{email:string;password:string;restaurant:string}|null>(null);

  const todayOrders = useMemo(() => orders.filter(o => new Date(o.created_at).toDateString() === new Date().toDateString()), [orders]);
  const revenue = todayOrders.filter(o => o.payment_status === 'paid').reduce((sum, o) => sum + Number(o.total_xaf || 0), 0);

  async function load() {
    if (!supabase) { setError('Connexion Supabase absente. Configure les variables NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY.'); setLoading(false); return; }
    setLoading(true); setError('');
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) { setUserId(''); setLoading(false); return; }
    setUserId(user.id);
    const { data: admin, error: adminError } = await supabase.from('platform_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    if (adminError || !admin) { setError('Ce compte ne possède pas les droits administrateur général RESTO241.'); setLoading(false); return; }
    const [r, o, s] = await Promise.all([
      supabase.from('restaurants').select('id,name,slug,phone,address,is_active,created_at').order('created_at', { ascending: false }),
      supabase.from('orders').select('id,restaurant_id,status,total_xaf,payment_status,created_at').order('created_at', { ascending: false }).limit(1000),
      supabase.from('restaurant_staff').select('id,restaurant_id,role,full_name')
    ]);
    if (r.error) setError(r.error.message);
    setRestaurants(r.data || []); setOrders(o.data || []); setStaff(s.data || []);
    if (o.error) setError(o.error.message);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setSaving(true); setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message); else await load();
    setSaving(false);
  }

  async function addRestaurant(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setSaving(true); setError(''); setNotice('');
    const slug = form.slug.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const { error } = await supabase.from('restaurants').insert({ name: form.name.trim(), slug, phone: form.phone.trim() || null, address: form.address.trim() || null, is_active: false });
    if (error) setError(error.message);
    else { setNotice('Restaurant enregistré en brouillon. Active-le après validation et configuration.'); setForm({ name: '', slug: '', phone: '', address: '' }); setShowForm(false); await load(); }
    setSaving(false);
  }

  async function createManager(e: React.FormEvent) {
    e.preventDefault(); if (!supabase || !managerRestaurantId) return;
    setManagerSaving(true); setError(''); setNotice(''); setManagerCredentials(null);
    const { data, error } = await supabase.functions.invoke('create-restaurant-manager', { body: { restaurant_id: managerRestaurantId, email: managerEmail.trim(), full_name: managerName.trim() } });
    if (error || data?.error) setError(data?.error || error?.message || 'Création du compte impossible.');
    else { setManagerCredentials({ email: data.manager.email, password: data.temporary_password, restaurant: data.manager.restaurant }); setNotice('Compte responsable créé. Copie le mot de passe temporaire et transmets-le de manière confidentielle.'); setManagerName(''); setManagerEmail(''); await load(); }
    setManagerSaving(false);
  }

  async function toggleRestaurant(r: Restaurant) {
    if (!supabase) return;
    const { error } = await supabase.from('restaurants').update({ is_active: !r.is_active, updated_at: new Date().toISOString() }).eq('id', r.id);
    if (error) setError(error.message); else await load();
  }

  async function logout() { await supabase?.auth.signOut(); setRestaurants([]); setOrders([]); setStaff([]); setUserId(''); }

  if (!userId && !loading) return <main className="min-h-screen p-5 md:p-10 max-w-xl mx-auto"><a href="/" className="brand">RESTO<span>241</span></a><section className="panel mt-8"><p className="text-sm font-bold text-green-700">ADMINISTRATION CENTRALE</p><h1 className="text-3xl font-black mt-2">Connexion administrateur général</h1><p className="text-gray-500 mt-2">Accès réservé à la personne qui administre la plateforme RESTO241.</p><form onSubmit={login} className="mt-6 space-y-3"><label className="block text-sm font-semibold">Adresse e-mail</label><input className="field" type="email" required value={email} onChange={e=>setEmail(e.target.value)} /><label className="block text-sm font-semibold">Mot de passe</label><input className="field" type="password" required value={password} onChange={e=>setPassword(e.target.value)} /><button className="btn w-full" disabled={saving}>{saving ? 'Connexion…' : 'Se connecter'}</button></form>{error && <p className="mt-4 text-red-700 bg-red-50 p-3 rounded-lg">{error}</p>}</section></main>;

  return <main className="min-h-screen max-w-7xl mx-auto p-4 md:p-8">
    <header className="flex flex-wrap justify-between items-center gap-4"><div><a href="/" className="brand">RESTO<span>241</span></a><p className="text-xs uppercase tracking-widest text-green-700 font-bold mt-3">Administration générale</p><h1 className="text-3xl md:text-4xl font-black mt-1">Vue d'ensemble</h1><p className="text-gray-500">Supervision de tous les restaurants partenaires.</p></div><div className="flex gap-2"><button className="border rounded-xl px-4 py-2" onClick={()=>void load()}>Actualiser</button><button className="border rounded-xl px-4 py-2" onClick={logout}>Déconnexion</button></div></header>
    {error && <p className="mt-5 text-red-700 bg-red-50 p-3 rounded-lg">{error}</p>}{notice && <p className="mt-5 text-green-800 bg-green-50 p-3 rounded-lg">{notice}</p>}
    <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-7">
      {[['Restaurants',restaurants.length],['Restaurants actifs',restaurants.filter(r=>r.is_active).length],['Commandes aujourd’hui',todayOrders.length],['Recettes confirmées aujourd’hui',money(revenue)]].map(([label,value])=><article key={String(label)} className="panel"><p className="text-sm text-gray-500">{label}</p><p className="text-2xl font-black mt-2">{loading?'…':value}</p></article>)}
    </section>
    <section className="panel mt-6"><div className="flex justify-between items-center gap-3 flex-wrap"><div><h2 className="text-xl font-black">Restaurants partenaires</h2><p className="text-sm text-gray-500">Chaque établissement dispose de son propre espace et de ses QR codes de table.</p></div><button className="btn" onClick={()=>setShowForm(v=>!v)}>{showForm?'Fermer':'＋ Ajouter un restaurant'}</button></div>
      {showForm && <form onSubmit={addRestaurant} className="grid md:grid-cols-2 gap-3 mt-5 p-4 bg-gray-50 rounded-xl"><input className="field" required placeholder="Nom du restaurant" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/><input className="field" required placeholder="Identifiant URL (ex. chez-marie)" value={form.slug} onChange={e=>setForm({...form,slug:e.target.value})}/><input className="field" placeholder="Téléphone" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/><input className="field" placeholder="Adresse" value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/><button className="btn md:col-span-2" disabled={saving}>{saving?'Enregistrement…':'Enregistrer le restaurant'}</button></form>}
      <div className="overflow-x-auto mt-5"><table className="w-full text-sm"><thead><tr className="text-left border-b text-gray-500"><th className="py-3 pr-3">Établissement</th><th className="py-3 pr-3">Responsables / équipe</th><th className="py-3 pr-3">Commandes</th><th className="py-3 pr-3">Statut</th><th className="py-3">Action</th></tr></thead><tbody>{restaurants.map(r=><tr key={r.id} className="border-b last:border-0"><td className="py-3 pr-3"><b>{r.name}</b><p className="text-xs text-gray-500">/r/{r.slug}</p></td><td className="py-3 pr-3">{staff.filter(s=>s.restaurant_id===r.id).length} compte(s)</td><td className="py-3 pr-3">{orders.filter(o=>o.restaurant_id===r.id).length}</td><td className="py-3 pr-3"><span className={r.is_active?'text-green-700':'text-amber-700'}>{r.is_active?'Actif':'En attente'}</span></td><td className="py-3"><div className="flex flex-col gap-2 items-start"><button className="border rounded-lg px-3 py-1.5" onClick={()=>void toggleRestaurant(r)}>{r.is_active?'Suspendre':'Activer'}</button><button className="text-green-700 underline text-xs" onClick={()=>{setManagerRestaurantId(r.id);setManagerCredentials(null)}}>Créer accès responsable</button></div></td></tr>)}</tbody></table>{!loading && restaurants.length===0 && <p className="py-8 text-center text-gray-500">Aucun restaurant enregistré pour le moment.</p>}</div>
      {managerRestaurantId && <form onSubmit={createManager} className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
        <h3 className="font-black text-lg">Créer le compte du responsable</h3>
        <p className="text-sm text-gray-600 mt-1">Restaurant : {restaurants.find(r=>r.id===managerRestaurantId)?.name}</p>
        <div className="grid md:grid-cols-2 gap-3 mt-3"><input className="field" required placeholder="Nom complet du responsable" value={managerName} onChange={e=>setManagerName(e.target.value)}/><input className="field" required type="email" placeholder="Adresse e-mail de connexion" value={managerEmail} onChange={e=>setManagerEmail(e.target.value)}/></div>
        <div className="flex gap-2 mt-3"><button className="btn" disabled={managerSaving}>{managerSaving?'Création…':'Créer le compte responsable'}</button><button type="button" className="border rounded-lg px-4" onClick={()=>setManagerRestaurantId('')}>Annuler</button></div>
      </form>}
      {managerCredentials && <div className="mt-4 rounded-xl border p-4"><h3 className="font-bold">Accès créé — {managerCredentials.restaurant}</h3><p className="text-sm mt-2">E-mail : <b>{managerCredentials.email}</b></p><p className="text-sm mt-1">Mot de passe temporaire : <b className="font-mono">{managerCredentials.password}</b></p><button type="button" className="border rounded-lg px-3 py-2 mt-3" onClick={()=>void GenUI.copy('Identifiant : '+managerCredentials.email+'\nMot de passe temporaire : '+managerCredentials.password)}>Copier les identifiants</button><p className="text-xs text-gray-500 mt-2">Ce mot de passe ne sera affiché qu'ici après la création. Le responsable devra le conserver de manière confidentielle.</p></div>}
    </section>
    <section className="panel mt-6"><h2 className="text-xl font-black">Activité récente</h2><div className="overflow-x-auto mt-3"><table className="w-full text-sm"><thead><tr className="text-left text-gray-500 border-b"><th className="py-2">Restaurant</th><th>Commande</th><th>Montant</th><th>Paiement</th><th>Date</th></tr></thead><tbody>{orders.slice(0,12).map(o=><tr key={o.id} className="border-b"><td className="py-3">{restaurants.find(r=>r.id===o.restaurant_id)?.name||'Restaurant'}</td><td>#{o.id.slice(0,8)}</td><td>{money(Number(o.total_xaf))}</td><td>{o.payment_status==='paid'?'Payé':'En attente'}</td><td>{new Date(o.created_at).toLocaleString('fr-FR')}</td></tr>)}</tbody></table>{!orders.length&&<p className="py-5 text-gray-500">Aucune commande enregistrée.</p>}</div></section>
    <p className="text-xs text-gray-400 text-center mt-8">RESTO241 · Administration générale · Données centralisées Supabase</p>
  </main>;
}
