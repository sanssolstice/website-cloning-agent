// Independently authored structural fixture, no external scripts or assets.
export const catalogFixture=`<title>Independent product catalog</title><style>
body{margin:0;font:16px system-ui,sans-serif}
main>section{max-width:1100px;width:calc(100% - 32px);margin:20px auto}
.layout{display:grid;grid-template-columns:210px minmax(0,1fr);gap:20px}
aside{background:white;border:1px solid #aaa;padding:20px;box-sizing:border-box}
aside label{display:block;margin:8px 0}aside input[type=range]{width:100%}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
article{background:#fff;color:#222;border:1px solid #ddd;min-width:0}
article button{background:#243e92;color:white}
article img{width:100%;height:125px;display:block}
@media(max-width:680px){.layout{grid-template-columns:1fr}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style><main><section><h2>Shop by category</h2><button>Paper</button><button>Tools</button></section>
<section><h1>Example product catalog</h1><div class="layout"><aside><h3>Filters</h3><label><input type="radio" name="cat" value="PRIVATE_RADIO_TOKEN">Paper</label><label><input type="radio" name="cat" value="PRIVATE_RADIO_TOKEN_2">Tools</label><h4>Maximum Price</h4><input type="range" min="0" max="1000" value="777"><h4>Minimum Rating</h4><select><option>PRIVATE_RATING_OPTION</option></select></aside>
<div><input type="search" aria-label="Search products"><select aria-label="Sort products"><option>PRIVATE_SORT_OPTION</option></select><div class="cards">
${[["Field journal","Paper"],["Desk pad","Paper"],["Metal ruler","Tools"],["Pencil sharpener","Tools"]].map(([name,group])=>`<article><img src="https://unavailable.invalid/asset" alt=""><h3>${name}</h3><span>${group}</span><p>$987.65</p><button>Add to cart</button></article>`).join("")}
</div></div></div></section></main>`;
