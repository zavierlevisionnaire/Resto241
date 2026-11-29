import MenuClient from './MenuClient';
export default async function MenuPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{table?:string}>}){
 const p=await params; const q=await searchParams;
 return <MenuClient slug={p.slug} table={q.table||''}/>;
}