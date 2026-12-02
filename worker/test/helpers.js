export class Bucket {
  data = new Map(); serial = 0;
  async put(key, text, options = {}) {
    const old = this.data.get(key); const c = options.onlyIf;
    if(c?.etagDoesNotMatch === '*' && old) return null;
    if(c?.etagMatches && old?.etag !== c.etagMatches) return null;
    const object = {key, text, etag:String(++this.serial)};this.data.set(key,object);return object;
  }
  async get(key) { const o=this.data.get(key);return o ? {...o,json:async()=>JSON.parse(o.text)} : null; }
  async list({prefix,cursor}) {
    const all=[...this.data.keys()].filter(k=>k.startsWith(prefix)).sort();const start=Number(cursor||0);const keys=all.slice(start,start+7);const truncated=start+7<all.length;
    return {objects:keys.map(key=>({key})),truncated,cursor:truncated?String(start+7):undefined};
  }
}
