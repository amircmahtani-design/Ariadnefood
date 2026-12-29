/* Turns a recipe into a real Word document (.docx) on the phone itself: no library, no server.
   recipeDocx({title, meta, side, ing:[], method:[]}) returns a File named after the dish. */
(function(){
  const MIME="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const x=s=>String(s??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replace(/\s+/g," ").trim().replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',W='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',R="http://schemas.openxmlformats.org/officeDocument/2006/relationships",P="http://schemas.openxmlformats.org/package/2006";
  const para=(style,t)=>`<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${x(t)}</w:t></w:r></w:p>`;
  const font=f=>`<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:eastAsia="${f}" w:cs="${f}"/>`;
  const style=(id,name,ppr,rpr,extra="")=>`<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/>${extra}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const STYLES=`${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${font("Arial")}<w:color w:val="2A2723"/><w:sz w:val="23"/><w:szCs w:val="23"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${style("Title","Title",'<w:keepNext/><w:spacing w:before="0" w:after="80" w:line="252" w:lineRule="auto"/>',`${font("Georgia")}<w:b/><w:sz w:val="48"/><w:szCs w:val="48"/>`,'<w:next w:val="Normal"/>')}
${style("Subtitle","Subtitle",'<w:spacing w:before="0" w:after="60"/>','<w:color w:val="5F5A52"/>','<w:next w:val="Normal"/>')}
${style("Heading1","heading 1",'<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="C9CFBE"/></w:pBdr><w:spacing w:before="320" w:after="140"/><w:outlineLvl w:val="0"/>',`${font("Georgia")}<w:b/><w:color w:val="4E6040"/><w:sz w:val="30"/><w:szCs w:val="30"/>`,'<w:next w:val="Normal"/>')}
${style("Ingredient","Ingredient",'<w:keepLines/><w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:after="50"/>',"")}
${style("Step","Step",'<w:keepLines/><w:numPr><w:numId w:val="2"/></w:numPr><w:spacing w:after="120"/>',"")}
</w:styles>`;
  const lvl=(id,fmt,txt,rpr)=>`<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${txt}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="454" w:hanging="454"/></w:pPr><w:rPr>${rpr}</w:rPr></w:lvl></w:abstractNum>`;
  const NUM=`${HEAD}<w:numbering ${W}>${lvl(1,"bullet","•",font("Arial")+'<w:color w:val="4E6040"/>')}${lvl(2,"decimal","%1.",'<w:b/><w:color w:val="4E6040"/>')}<w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num></w:numbering>`;
  const CT=`${HEAD}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${MIME}.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const RELS=`${HEAD}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${P}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const DRELS=`${HEAD}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/numbering" Target="numbering.xml"/></Relationships>`;
  const T=[...Array(256)].map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0});
  const crc=b=>{let c=0xFFFFFFFF;for(const v of b)c=T[(c^v)&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
  // A plain ZIP with nothing compressed: a recipe is only a few KB
  function zip(files){
    const enc=new TextEncoder(),out=[],dir=[];let off=0,dirLen=0;
    const d=new Date(),time=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,date=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate();
    const rec=a=>{const b=new Uint8Array(a.reduce((n,[s])=>n+s,0)),v=new DataView(b.buffer);let p=0;for(const [s,n] of a){s===2?v.setUint16(p,n,true):v.setUint32(p,n,true);p+=s}return b};
    for(const [name,text] of files){
      const nm=enc.encode(name),data=enc.encode(text),c=crc(data),common=[[2,20],[2,0x800],[2,0],[2,time],[2,date],[4,c],[4,data.length],[4,data.length],[2,nm.length],[2,0]];
      const h=rec([[4,0x04034b50],...common]);out.push(h,nm,data);
      const e=rec([[4,0x02014b50],[2,20],...common,[2,0],[2,0],[2,0],[4,0],[4,off]]);dir.push(e,nm);dirLen+=e.length+nm.length;off+=h.length+nm.length+data.length;
    }
    return [...out,...dir,rec([[4,0x06054b50],[2,0],[2,0],[2,files.length],[2,files.length],[4,dirLen],[4,off],[2,0]])];
  }
  window.recipeDocx=function(r){
    const now=new Date().toISOString().replace(/\.\d+Z$/,"Z"),title=String(r.title||"Recipe").trim();
    const body=[para("Title",title),r.meta&&para("Subtitle",r.meta),r.side&&para("Subtitle",`Serve with ${r.side}`),
      r.ing?.length&&para("Heading1","Ingredients")+r.ing.map(t=>para("Ingredient",t)).join(""),
      r.method?.length&&para("Heading1","Method")+r.method.map(t=>para("Step",t)).join("")].filter(Boolean).join("");
    const parts=zip([["[Content_Types].xml",CT],["_rels/.rels",RELS],
      ["word/document.xml",`${HEAD}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1247" w:right="1247" w:bottom="1247" w:left="1247" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`],
      ["word/styles.xml",STYLES],["word/numbering.xml",NUM],["word/_rels/document.xml.rels",DRELS],
      ["docProps/core.xml",`${HEAD}<cp:coreProperties xmlns:cp="${P}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>Lia &amp; Amir</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`]]);
    const name=title.replace(/[\\/:*?"<>|\u0000-\u001F]+/g," ").replace(/\s+/g," ").trim().slice(0,100).replace(/[. ]+$/,"")||"Recipe";
    return new File(parts,`${name}.docx`,{type:MIME});
  };
})();
