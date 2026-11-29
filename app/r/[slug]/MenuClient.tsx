'use client';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';
type Product={id:string;name:string;description?:string;price_xaf:number;category_id?:string};
type Category={id:string;name:string;sort_order:number};
type RestaurantInfo={id:string;name:string;mobile_money_number:string|null;mobile_money_name:string|null};
export default function MenuClient({slug,table}:{slug:string;table:string}){
 const [products,setProducts]=useState<Product[]>([]);const [categories,setCategories]=useState<Category[]>([]);
 const [quantities,setQuantities]=useState<Record<string,number>>({});const [restaurant,setRestaurant]=useState<RestaurantInfo|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [note,setNote]=useState('');const [paymentMethod,setPaymentMethod]=useState<'cash'|'mobile_money'>('cash');const [submitting,setSubmitting]=useState(false);const [success,setSuccess]=useState<{number:number,total:number}|null>(null);
 useEffect(()=>{async function load(){
  if(!supabase){setError('La base de données n’est pas encore connectée.');setLoading(false);return;}
  const {data:r,error:re}=await supabase.from('restaurants').select('id,name,mobile_money_number,mobile_money_name').eq('slug',slug).eq('is_active',true).maybeSingle();
  if(re||!r){setError('Restaurant non trouvé ou temporairement indisponible.');setLoading(false);return;}
  setRestaurant(r);
  const [c,p]=await Promise.all([supabase.from('categories').select('id,name,sort_order').eq('restaurant_id',r.id).eq('is_active',true).order('sort_order'),supabase.from('products').select('id,name,description,price_xaf,category_id').eq('restaurant_id',r.id).eq('is_available',true)]);
  if(c.error||p.error){setError('Impossible de charger le menu.');}else{setCategories(c.data||[]);setProducts(p.data||[]);}
  setLoading(false);
 }load()},[slug]);
 const total=products.reduce((acc,p)=>acc+(Number(p.price_xaf)||0)*(quantities[p.id]||0),0);
 const count=Object.values(quantities).reduce((a,b)=>a+b,0);
 const change=(id:string,delta:number)=>setQuantities(q=>({...q,[id]:Math.max(0,Math.min(25,(q[id]||0)+delta))}));
 async function sendOrder(){
  if(!supabase){setError('La base de données n’est pas connectée.');return;}
  if(!table){setError('Le numéro de table est manquant. Scannez le QR code de votre table.');return;}
  if(paymentMethod==='mobile_money'&&!restaurant?.mobile_money_number){setError('Le restaurant n’a pas encore configuré son numéro Mobile Money. Choisissez le paiement en espèces ou contactez le personnel.');return;}
  const items=products.filter(p=>(quantities[p.id]||0)>0).map(p=>({product_id:p.id,quantity:quantities[p.id]}));
  if(!items.length){setError('Ajoutez au moins un plat au panier.');return;}
  setSubmitting(true);setError('');
  try{
   const {data,error}=await supabase.rpc('submit_restaurant_order',{p_slug:slug,p_table:table,p_items:items,p_note:note,p_payment_method:paymentMethod});
   if(error)throw error;
   if(!data)throw new Error('La commande n’a pas été confirmée.');
   setSuccess({number:Number(data.order_number),total:Number(data.total_xaf)});setQuantities({});setNote('');
  }catch(e){setError(e instanceof Error?e.message:'Erreur lors de l’envoi');}finally{setSubmitting(false)}
 }
 return <main className="min-h-screen max-w-2xl mx-auto bg-white p-5"><header className="bg-[#159447] text-white -mx-5 -mt-5 p-5"><a href="/" className="text-xl font-black">RESTO<span className="text-[#FCD116]">241</span></a><p className="mt-2">{restaurant?.name||slug}</p>{table&&<p className="text-sm">Table {table}</p>}</header>
 <h1 className="text-2xl font-black mt-6">Menu</h1><p className="text-gray-500 text-sm">Tarifs en FCFA</p>
 {loading&&<p className="py-8">Chargement du menu…</p>}
 {!loading&&!products.length&&!error&&<p className="panel mt-4">Aucun plat disponible pour le moment.</p>}
 {error&&<p className="text-red-700 bg-red-50 rounded-lg p-3 mt-4">{error}</p>}
 {categories.map(cat=><section key={cat.id} className="mt-6"><h2 className="font-bold text-lg mb-2">{cat.name}</h2>{products.filter(p=>p.category_id===cat.id).map(p=><article key={p.id} className="flex justify-between items-center border-b py-4"><div><b>{p.name}</b>{p.description&&<p className="text-sm text-gray-500">{p.description}</p>}<p className="text-sm text-gray-600">{Number(p.price_xaf).toLocaleString('fr-FR')} FCFA</p></div><div className="flex gap-2 items-center"><button className="border rounded w-8 h-8" onClick={()=>change(p.id,-1)}>−</button><b>{quantities[p.id]||0}</b><button className="btn" onClick={()=>change(p.id,1)}>+</button></div></article>)}</section>)}
 {products.filter(p=>!categories.some(c=>c.id===p.category_id)).length>0&&<section className="mt-6"><h2 className="font-bold text-lg mb-2">Autres</h2>{products.filter(p=>!categories.some(c=>c.id===p.category_id)).map(p=><article key={p.id} className="flex justify-between items-center border-b py-4"><div><b>{p.name}</b><p>{Number(p.price_xaf).toLocaleString('fr-FR')} FCFA</p></div><div className="flex gap-2"><button className="border rounded w-8 h-8" onClick={()=>change(p.id,-1)}>−</button>{quantities[p.id]||0}<button className="btn" onClick={()=>change(p.id,1)}>+</button></div></article>)}</section>}
 {count>0&&<section className="panel sticky bottom-3 mt-6 shadow-lg"><h2 className="font-bold">Panier ({count})</h2><p className="text-2xl font-black mt-2">{total.toLocaleString('fr-FR')} FCFA</p><textarea className="field mt-3" placeholder="Note pour la cuisine (facultatif)" value={note} onChange={e=>setNote(e.target.value)}/><h3 className="font-bold mt-4">Mode de paiement</h3><label className="flex items-center gap-3 border rounded-lg p-3 mt-2"><input type="radio" name="payment" checked={paymentMethod==='cash'} onChange={()=>setPaymentMethod('cash')}/><span><b>Espèces</b><small className="block text-gray-500">Vous réglez directement auprès du personnel.</small></span></label><label className="flex items-center gap-3 border rounded-lg p-3 mt-2"><input type="radio" name="payment" checked={paymentMethod==='mobile_money'} onChange={()=>setPaymentMethod('mobile_money')}/><span><b>Mobile Money</b><small className="block text-gray-500">Transfert au numéro du restaurant, confirmation par le responsable.</small></span></label>{paymentMethod==='mobile_money'&&<div className="rounded-lg bg-green-50 p-3 mt-3 text-sm"><b>Coordonnées de paiement</b><p className="mt-1">Bénéficiaire : {restaurant?.mobile_money_name||'À confirmer auprès du restaurant'}</p><p>Numéro : {restaurant?.mobile_money_number||'Non configuré'}</p><p className="mt-2 text-gray-600">Effectuez le transfert après l’envoi de la commande. Le responsable du restaurant confirmera la réception.</p></div>}<button className="btn w-full mt-3" disabled={submitting} onClick={sendOrder}>{submitting?'Envoi…':'Envoyer ma commande'}</button><p className="text-xs text-gray-500 mt-2">La commande est transmise au restaurant. Le personnel vous servira à votre table.</p></section>}
 {success&&<div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center"><div className="text-4xl">✓</div><h2 className="text-2xl font-black mt-3">Commande envoyée !</h2><p className="mt-2">N° {success.number}</p><p className="font-bold mt-2">{success.total.toLocaleString('fr-FR')} FCFA</p>{paymentMethod==='mobile_money'&&<p className="text-sm mt-3 text-gray-600">Effectuez votre transfert Mobile Money aux coordonnées affichées. Le restaurant validera le paiement en interne.</p>}<button className="btn mt-5 w-full" onClick={()=>setSuccess(null)}>Continuer</button></div></div>}
 </main>
}
