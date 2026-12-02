export const MAX_FIELD_LENGTH = 2500;
export const MAX_LIST_ITEMS = 50;
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
function typeChamp(key, value, declared) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (plainObject(value)) return 'object';
  if (typeof value === 'string') {
    if (key === 'url' || /url$/i.test(key) || declared === 'url') return 'url';
    if (key === 'dateVerification' || declared === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(value)) return 'date';
    return 'string';
  }
  if (typeof value === 'boolean' || typeof value === 'number') return typeof value;
  throw new Error('Type de champ non pris en charge : ' + key + '.');
}
export function typesChamps(tool) {
  return Object.fromEntries(Object.entries(tool.champs).map(([key,value]) => [key,typeChamp(key,value,tool.typesChamps?.[key])]));
}
function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000-') && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
function validateJSON(value, depth=0) {
  if(depth>5)throw new Error('Un champ structuré est trop imbriqué (5 niveaux maximum).');
  if(value===null||typeof value==='boolean')return;
  if(typeof value==='string'){if(value.length>MAX_FIELD_LENGTH)throw new Error('Un texte dépasse 2 500 caractères.');return;}
  if(typeof value==='number'&&Number.isFinite(value))return;
  if(Array.isArray(value)){if(value.length>MAX_LIST_ITEMS)throw new Error('Une liste dépasse 50 éléments.');for(const item of value)validateJSON(item,depth+1);return;}
  if(plainObject(value)){if(Object.keys(value).length>50)throw new Error('Un objet dépasse 50 propriétés.');for(const item of Object.values(value))validateJSON(item,depth+1);return;}
  throw new Error('Valeur JSON invalide.');
}
export function validateChamps(fields, tool) {
  if(!plainObject(fields))throw new Error('Champs invalides.');
  const expected=Object.keys(tool.champs);
  if(Object.keys(fields).length!==expected.length||expected.some(key=>!Object.hasOwn(fields,key)))throw new Error('Tous les champs existants doivent être conservés.');
  const types=typesChamps(tool);
  const result=Object.fromEntries(expected.map(key=>{
    const type=types[key],value=fields[key];
    const correctType=type==='null'?value===null:type==='array'?Array.isArray(value):type==='object'?plainObject(value):typeof value===(['url','date'].includes(type)?'string':type);
    if(!correctType)throw new Error('Le type du champ « '+key+' » doit être conservé.');
    validateJSON(value);
    const normalized=typeof value==='string'?value.trim():value;
    if(type==='date'&&normalized&&!validDate(normalized))throw new Error('Date invalide : '+key+'.');
    if(type==='url'&&normalized){
      try{const url=new URL(normalized);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();}
      catch{throw new Error('URL HTTP ou HTTPS valide requise : '+key+'.');}
    }
    return[key,normalized];
  }));
  if(typeof result.nom!=='string'||!result.nom)throw new Error('Le nom est obligatoire.');
  if(typeof result.url!=='string'||!result.url)throw new Error('L’URL est obligatoire.');
  return result;
}
