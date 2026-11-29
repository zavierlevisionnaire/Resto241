'use client';
import {useCallback,useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';
type Item={id:string;product_name:string;quantity:number;note?:string|null};
type Order={id:string;order_number:number;status:string;total_xaf:number;payment_method:string;payment_status:string;created_at:string;customer_note:string|null;dining_tables:{table_number:string}|null;order_items:Item[]};
export default function CookPage(){
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [orders,setOrders]=useState<Order[]>([]);const [restaurant,setRestaurant]=useState('');const [role,setRole]=useState('');const [error,setError]=useState('');const [loading,setLoading]=useState(true);const [busy,setBusy]=useState('');
 const load=useCallback(async()=>{
  if(!supabase){setError('Connexion Supabase non configurée.');setLoading(false);return;}
  const {data:session}=await supabase.auth.getSession();const user=session.session?.user;
  if(!user){setLoading(false);return;}
  const {data:staff,error:staffError}=await supabase.from('restaurant_staff').select('restaurant_id,role').eq('id',user.id).maybeSingle();
  if(staffError||!staff){setError('Ce compte n’est pas associé à une équipe de restaurant.');setLoading(false);return;}
  if(!['cook','manager'].includes(staff.role)){setError('Cet espace est réservé aux cuisiniers et responsables du restaurant.');setLoading(false);return;}
  setRole(staff.role);
  const {data:r}=await supabase.from('restaurants').select('name').eq('id',staff.restaurant_id).maybeSingle();setRestaurant(r?.name||'Restaurant');
  const {data,error:orderError}=await supabase.from('orders').select('id,order_number,status,total_xaf,payment_method,payment_status,created_at,customer_note,dining_tables(table_number),order_items(id,product_name,quantity,note)').eq('restaurant_id',staff.restaurant_id).in('status',['new','preparing','ready']).order('created_at',{ascending:true});
  if(orderError)setError(orderError.message);else setOrders((data||[]) as unknown as Order[]);
  setLoading(false);
 },[]);
 useEffect(()=>{void load();const channel=supabase?.channel('resto241-kitchen-orders').on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>{void load()}).subscribe();return()=>{if(channel)supabase?.removeChannel(channel)}},[load]);
 async function login(e:React.FormEvent){e.preventDefault();if(!supabase)return;setLoading(true);setError('');const {error}=await supabase.auth.signInWithPassword({email,password});if(error){setError(error.message);setLoading(false)}else await load()}
 async function changeStatus(order:Order,status:'preparing'|'ready'|'served'){
  if(!supabase)return;setBusy(order.id);setError('');const {error}=await supabase.from('orders').update({status,updated_at:new Date().toISOString()}).eq('id',order.id);
  if(error)setError(error.message);else await load();setBusy('');
 }
 async function logout(){await supabase?.auth.signOut();setOrders([]);setRestaurant('');setRole('')}
 const active=orders.filter(o=>o.status!=='ready');const ready=orders.filter(o=>o.status==='ready');
 return <main className="min-h-screen max-w-6xl mx-auto p-4 md:p-7"><header className="flex justify-between items-center gap-3"><div><a href="/" className="brand">RESTO<span>241</span></a><p className="text-sm text-gray-500 mt-2">Écran de production · {restaurant||'Cuisine'}</p></div>{role&&<button className="border rounded-lg px-3 py-2" onClick={logout}>Déconnexion</button>}</header>
 {!role&&<form onSubmit={login} className="panel mt-8 max-w-md"><h1 className="text-2xl font-black">Connexion cuisine</h1><label className="block text-sm font-semibold mt-4">Adresse e-mail</label><input className="field mt-2" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/><label className="block text-sm font-semibold mt-4">Mot de passe</label><input className="field mt-2" type="password" required value={password} onChange={e=>setPassword(e.target.value)}/><button className="btn w-full mt-4" disabled={loading}>Se connecter</button></form>}
 {error&&<p className="mt-4 rounded-lg bg-red-50 text-red-700 p-3">{error}</p>}
 {role&&<><div className="grid grid-cols-2 gap-3 mt-6"><article className="panel"><p className="text-sm text-gray-500">À préparer</p><p className="text-3xl font-black">{active.length}</p></article><article className="panel"><p className="text-sm text-gray-500">Prêtes à servir</p><p className="text-3xl font-black">{ready.length}</p></article></div><div className="flex items-center justify-between mt-7"><h1 className="text-2xl font-black">Commandes en cours</h1><button className="border rounded-lg px-3 py-2" onClick={()=>void load()}>Actualiser</button></div>{loading&&<p className="py-8">Chargement…</p>}{!loading&&!orders.length&&<section className="panel mt-4 text-center py-10"><p className="text-3xl">✓</p><b className="block mt-2">Aucune commande en attente</b><p className="text-sm text-gray-500 mt-1">Les nouvelles commandes apparaîtront ici automatiquement.</p></section>}<div className="grid md:grid-cols-2 gap-4 mt-4">{orders.map(o=><article key={o.id} className="panel border-l-4 border-l-green-600"><div className="flex justify-between gap-3"><div><p className="text-xs text-gray-500">COMMANDE N° {o.order_number}</p><h2 className="text-2xl font-black">Table {o.dining_tables?.table_number||'—'}</h2></div><span className={o.status==='ready'?'text-green-700 font-bold':'text-amber-700 font-bold'}>{o.status==='new'?'Nouvelle':o.status==='preparing'?'En préparation':'Prête'}</span></div><p className="text-xs text-gray-500 mt-1">{new Date(o.created_at).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</p><div className="mt-4 space-y-2">{(o.order_items||[]).map(i=><div key={i.id} className="flex justify-between border-b pb-2"><b>{i.quantity} × {i.product_name}</b>{i.note&&<span className="text-xs text-gray-500">{i.note}</span>}</div>)}</div>{o.customer_note&&<p className="bg-amber-50 rounded-lg p-2 text-sm mt-3">Note : {o.customer_note}</p>}<p className="font-bold mt-3">{Number(o.total_xaf).toLocaleString('fr-FR')} FCFA · {o.payment_method==='mobile_money'?'Mobile Money':'Espèces'} · {o.payment_status==='paid'?'Payé':'Paiement à confirmer'}</p><div className="mt-4 flex gap-2">{o.status==='new'&&<button className="btn flex-1" disabled={busy===o.id} onClick={()=>void changeStatus(o,'preparing')}>Démarrer</button>}{o.status==='preparing'&&<button className="btn flex-1" disabled={busy===o.id} onClick={()=>void changeStatus(o,'ready')}>Marquer prête</button>}{o.status==='ready'&&<button className="btn flex-1" disabled={busy===o.id} onClick={()=>void changeStatus(o,'served')}>Servie à table</button>}</div></article>)}</div></>}
 </main>
}
