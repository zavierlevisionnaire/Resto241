import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
export async function POST(req:Request){
 if(!supabase) return NextResponse.json({error:'Backend RESTO241 non configuré. Les commandes ne peuvent pas être envoyées.'},{status:503});
 try{
  const body=await req.json();
  const {slug,table,items,note,payment_method='cash'}=body;
  if(typeof slug!=='string'||typeof table!=='string'||!Array.isArray(items)||!items.length) return NextResponse.json({error:'Commande invalide.'},{status:400});
  const {data,error}=await supabase.rpc('submit_restaurant_order',{p_slug:slug,p_table:table,p_items:items,p_note:note||null,p_payment_method:payment_method});
  if(error) return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,order:data});
 }catch(e){return NextResponse.json({error:'Impossible de traiter la commande.'},{status:400});}
}
