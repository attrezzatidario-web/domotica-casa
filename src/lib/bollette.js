import { bollette as chiedi, server } from './server.js'

const inBase64 = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(new Error('File non leggibile')); r.readAsDataURL(file) })
export async function leggiBolletta(file) {
  if (file.size > 4.2e6) throw new Error('Il PDF è troppo grande: massimo 4 MB')
  return (await chiedi({ azione: 'leggi', pdf: await inBase64(file) })).bolletta
}
// quanto ha consumato la lavatrice nei giorni scorsi
export async function leggiConsumi(dispositivo) {
  const { data, error } = await server.from('consumi').select('giorno,kwh').eq('dispositivo', dispositivo).order('giorno', { ascending: false }).limit(14)
  if (error) throw new Error('Consumi non letti')
  return data.map((c) => ({ ...c, kwh: Number(c.kwh) })).reverse()
}
