/* Lucora language, reference-rate conversion and configurable payment options. */
window.LucoraIntl = (() => {
  const languages = {
    en:"English", ar:"العربية", fr:"Français", es:"Español", de:"Deutsch",
    it:"Italiano", pt:"Português", ru:"Русский", tr:"Türkçe", "zh-CN":"中文", hi:"हिन्दी"
  };
  const snapshot = window.LUCORA_FX || {date:"",usd:{USD:1}};
  let rates = {...snapshot.usd}, rateDate = snapshot.date;
  const codes = Object.keys(rates).sort();
  const regions = {
    USD:"US EC PA SV TL", EUR:"AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK",
    GBP:"GB", EGP:"EG", CAD:"CA", AUD:"AU", NZD:"NZ", INR:"IN", JPY:"JP",
    CNY:"CN", HKD:"HK", SGD:"SG", KRW:"KR", AED:"AE", SAR:"SA", KWD:"KW",
    QAR:"QA", BHD:"BH", OMR:"OM", JOD:"JO", IQD:"IQ", MAD:"MA", DZD:"DZ",
    TND:"TN", TRY:"TR", RUB:"RU", UAH:"UA", BRL:"BR", MXN:"MX", ZAR:"ZA",
    CHF:"CH LI", SEK:"SE", NOK:"NO", DKK:"DK", PLN:"PL", CZK:"CZ", HUF:"HU",
    IDR:"ID", MYR:"MY", THB:"TH", PHP:"PH", VND:"VN", PKR:"PK", BDT:"BD",
    LKR:"LK", NGN:"NG", KES:"KE", GHS:"GH", ILS:"IL", TWD:"TW", ARS:"AR",
    CLP:"CL", COP:"CO", PEN:"PE", UYU:"UY"
  };
  function preferredCurrency() {
    try {
      const region=new Intl.Locale(navigator.language).maximize().region;
      return Object.keys(regions).find(c=>regions[c].split(" ").includes(region) && codes.includes(c)) || "USD";
    } catch { return "USD"; }
  }
  function rate(from,to) {
    if(from===to) return 1;
    return rates[from] && rates[to] ? rates[to]/rates[from] : null;
  }
  function label(code,language="en") {
    try {
      const name=new Intl.DisplayNames([language,"en"],{type:"currency"}).of(code);
      return code+" — "+name;
    } catch { return code; }
  }
  async function refresh() {
    try {
      const response=await fetch("https://latest.currency-api.pages.dev/v1/currencies/usd.json",
        {cache:"no-cache",signal:AbortSignal.timeout(12000)});
      if(!response.ok) return false;
      const data=await response.json();
      if(!data.usd || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) || data.date<rateDate) return false;
      const next={};
      for(const code of codes) {
        const value=data.usd[code.toLowerCase()];
        if(Number.isFinite(value)&&value>0) next[code]=value;
      }
      if(Object.keys(next).length<codes.length*.9 || !next.USD) return false;
      rates={...rates,...next}; rateDate=data.date;
      return true;
    } catch { return false; }
  }
  const methods={
    bank:{label:"International bank transfer",fields:[
      ["beneficiary","Account holder"],["bank","Bank name"],["account","IBAN or account number"],
      ["swift","SWIFT / BIC"],["currency","Payment currency"]]},
    paypal:{label:"PayPal",fields:[["url","HTTPS payment link"]]},
    wise:{label:"Wise",fields:[["url","HTTPS payment link"]]},
    card:{label:"Credit or debit card",fields:[["url","HTTPS payment link"]]},
    vodafone:{label:"Vodafone Cash",fields:[["number","Wallet number"]]}
  };
  const cleanUrl=value=>{
    try { const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:""; }
    catch {return "";}
  };
  function normalizePayments(value,legacy={}) {
    const result={};
    for(const [id,method] of Object.entries(methods)){
      const raw=value?.[id]||{};
      const item={enabled:raw.enabled===true};
      for(const [field] of method.fields) item[field]=String(raw[field]||"").trim().slice(0,500);
      if(item.url) item.url=cleanUrl(item.url);
      if(id==="bank"&&!codes.includes(item.currency)) item.currency="";
      if(id==="vodafone"&&!value && legacy.walletEnabled) {
        item.number=String(legacy.walletNumber||"").trim();item.enabled=Boolean(item.number);
      }
      const required=method.fields.every(([field])=>Boolean(item[field]));
      item.enabled=item.enabled&&required;
      result[id]=item;
    }
    return result;
  }
  function paymentSettings(host,values,t) {
    host.replaceChildren();
    for(const [id,method] of Object.entries(methods)){
      const box=document.createElement("fieldset");
      const legend=document.createElement("legend");legend.textContent=t(method.label);box.append(legend);
      const check=document.createElement("input");check.type="checkbox";check.id="pay-"+id+"-enabled";
      check.checked=values[id]?.enabled||false;
      const toggle=document.createElement("label");toggle.className="check-label";
      toggle.append(check,document.createTextNode(t("Enable payment method")));box.append(toggle);
      for(const [field,title] of method.fields){
        const labelEl=document.createElement("label");labelEl.append(document.createTextNode(t(title)));
        const input=document.createElement(field==="currency"?"select":"input");
        input.id="pay-"+id+"-"+field;
        if(field==="currency") {
          const blank=document.createElement("option");blank.value="";blank.textContent=t("Choose a currency");input.append(blank);
          for(const code of codes){
            const o=document.createElement("option");o.value=code;o.textContent=label(code);input.append(o);
          }
        }
        else {input.type=field==="url"?"url":field==="number"?"tel":"text";input.maxLength=500;input.autocomplete="off";}
        input.value=values[id]?.[field]||"";
        labelEl.append(input);box.append(labelEl);
      }
      host.append(box);
    }
  }
  function readPayments(t) {
    const values={};
    for(const [id,method] of Object.entries(methods)){
      const item={enabled:document.getElementById("pay-"+id+"-enabled").checked};
      for(const [field] of method.fields) item[field]=document.getElementById("pay-"+id+"-"+field).value.trim();
      if(item.enabled && (method.fields.some(([field])=>!item[field]) || (item.url&&!cleanUrl(item.url)))) {
        throw Error(t("Complete the details for ")+t(method.label));
      }
      values[id]=item;
    }
    return normalizePayments(values);
  }
  function paymentChoice(prefix,values,t) {
    const by=id=>document.getElementById(id);
    const wrap=by(prefix+"-payment-wrap"), select=by(prefix+"-payment"), note=by(prefix+"-wallet-note");
    wrap.hidden=false;select.replaceChildren();
    const cash=document.createElement("option");cash.value="cash";cash.textContent=t("Cash on delivery");select.append(cash);
    for(const [id,method] of Object.entries(methods)){
      const option=document.createElement("option");option.value=id;
      option.textContent=t(method.label)+(values[id]?.enabled?"":" · "+t("Setup required"));
      option.disabled=!values[id]?.enabled;select.append(option);
    }
    let reference=by(prefix+"-payment-reference");
    if(!reference){
      const labelEl=document.createElement("label");labelEl.id=prefix+"-reference-wrap";
      labelEl.append(document.createTextNode(t("Payment reference (optional)")));
      reference=document.createElement("input");reference.id=prefix+"-payment-reference";
      reference.maxLength=100;reference.autocomplete="off";labelEl.append(reference);note.after(labelEl);
    }
    reference.value="";
    function update(){
      const id=select.value, item=values[id];
      note.replaceChildren();note.hidden=id==="cash";
      by(prefix+"-reference-wrap").hidden=id==="cash";
      if(id==="bank"&&item?.enabled) {
        note.textContent=[t("Transfer currency")+": "+item.currency,item.beneficiary,item.bank,
          "IBAN / Account: "+item.account,"SWIFT / BIC: "+item.swift,t("Confirm the transfer with the store.")].join(" · ");
      } else if(item?.url&&item.enabled) {
        const a=document.createElement("a");a.href=item.url;a.target="_blank";a.rel="noopener noreferrer";
        a.textContent=t("Open payment link");note.append(a,document.createTextNode(" · "+t("Confirm the transfer with the store.")));
      } else if(id==="vodafone"&&item?.enabled) {
        note.textContent=t("Store wallet number: ")+item.number+" · "+t("Pay in EGP using the selected Egyptian wallet.");
      }
    }
    select.onchange=update;update();
  }
  function paymentLine(prefix,values,t) {
    const id=document.getElementById(prefix+"-payment").value;
    const method=methods[id]&&values[id]?.enabled?methods[id].label:"Cash on delivery";
    const ref=document.getElementById(prefix+"-payment-reference")?.value.trim();
    return t("Payment method: ")+t(method)+(ref?"\n"+t("Payment reference")+": "+ref:"");
  }
  return {languages,codes,label,rate,refresh,preferredCurrency,date:()=>rateDate,
    methods,normalizePayments,paymentSettings,readPayments,paymentChoice,paymentLine};
})();
