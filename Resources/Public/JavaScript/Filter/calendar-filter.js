import{html as y,LitElement as ne,nothing as C}from"lit";var L=(r,i,e={})=>{let t=e[r]?.[String(i)];if(t)return t;let a=[...`${r}:${i}`].reduce((s,l)=>s*31+l.charCodeAt(0)>>>0,0);return`hsl(${Math.round(a*137.508%360)} 68% 46%)`};import{html as p,LitElement as z,nothing as m}from"lit";var K=r=>{if(typeof r=="string")return r;if(!r)return"";if("domNodes"in r)return r.domNodes.map(e=>e.textContent??"").join("").trim();if(!("html"in r))return"";let i=document.createElement("template");return i.innerHTML=r.html,i.content.textContent?.trim()??""},M=r=>{if(!r)return null;let i=r instanceof Date?new Date(r.getTime()):new Date(r);return Number.isNaN(i.getTime())?null:i},x=(r,i)=>{try{return new Intl.DateTimeFormat(r.replace("_","-").split(".")[0]||"en",i)}catch{return new Intl.DateTimeFormat("en",i)}},D={day:"2-digit",month:"2-digit",year:"numeric"},O={hour:"2-digit",minute:"2-digit"},Q=(r,i)=>r.getFullYear()===i.getFullYear()&&r.getMonth()===i.getMonth()&&r.getDate()===i.getDate(),J=(r,i)=>{let e=M(r.start);if(!e)return"";let t=x(i,r.allDay===!0?D:{...D,...O}),a=t.format(e),n=M(r.end);if(!n)return a;if(r.allDay===!0&&n.setDate(n.getDate()-1),r.allDay!==!0&&Q(e,n)){let l=x(i,D).format(e),o=x(i,O);return`${l}, ${o.format(e)} \u2013 ${o.format(n)}`}let s=t.format(n);return a===s?a:`${a} \u2013 ${s}`},T=class r extends z{constructor(){super(...arguments);this.labels=null;this.appointmentSearchUrl="";this.locale="en";this.appointments=[];this.searchTerm="";this.activeResultIndex=-1;this.eventBus=window.top;this.searchTimer=null;this.searchRequestId=0;this.searchLoading=!1;this.handleSearchInput=e=>{this.searchTerm=e.target.value,this.activeResultIndex=-1,this.appointments=[],this.scheduleSearch()};this.handleSearchKeydown=e=>{let t=this.getSearchResults();if(e.key==="Escape"){this.clearSearch(),this.requestUpdate();return}if(t.length!==0){if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();let a=e.key==="ArrowDown"?1:-1;this.activeResultIndex=(this.activeResultIndex+a+t.length)%t.length,this.requestUpdate();return}e.key==="Enter"&&(e.preventDefault(),this.selectAppointment(t[this.activeResultIndex]??t[0]))}}}static{this.properties={labels:{attribute:!1},appointmentSearchUrl:{attribute:!1},locale:{attribute:!1}}}static{this.SEARCH_DEBOUNCE_MS=180}disconnectedCallback(){this.searchTimer!==null&&(window.clearTimeout(this.searchTimer),this.searchTimer=null),this.searchRequestId++,super.disconnectedCallback()}createRenderRoot(){return this}render(){let e=this.labels?.search??m,t=this.searchTerm.trim()!=="";return p`
      <div class="tree-toolbar">
        <div class="tree-toolbar__menu">
          <div class="tree-toolbar__search">
            <label
              for="xima-calendar-filter-search"
              class="visually-hidden"
            >
              ${e}
            </label>

            <input
              id="xima-calendar-filter-search"
              type="search"
              class="form-control form-control-sm search-input"
              placeholder=${e}
              autocomplete="off"
              role="combobox"
              aria-autocomplete="list"
              aria-controls="xima-calendar-appointment-suggestions"
              aria-expanded=${t&&!this.searchLoading}
              aria-activedescendant=${this.activeResultIndex>=0?this.getSuggestionId(this.activeResultIndex):m}
              .value=${this.searchTerm}
              @input=${this.handleSearchInput}
              @keydown=${this.handleSearchKeydown}
            />

            ${t&&!this.searchLoading?this.renderSuggestions():m}
          </div>
        </div>
      </div>
    `}renderSuggestions(){let e=this.getSearchResults();return p`
      <div
        id="xima-calendar-appointment-suggestions"
        class="tree-toolbar__suggestions"
        role="listbox"
      >
        ${e.length>0?e.map((t,a)=>this.renderSuggestion(t,a)):p`
            <div class="tree-toolbar__suggestions-empty">
              ${this.labels?.searchNoResults??m}
            </div>
          `}
      </div>
    `}getSearchResults(){return this.searchTerm.trim()?this.appointments:[]}renderSuggestion(e,t){let a=K(e.title)||(this.labels?.searchUntitled??""),n=J(e,this.locale),s=this.isPastAppointment(e);return p`
      <button
        type="button"
        id=${this.getSuggestionId(t)}
        class=${s?"tree-toolbar__suggestion tree-toolbar__suggestion--past":"tree-toolbar__suggestion"}
        role="option"
        aria-selected=${t===this.activeResultIndex}
        @mousedown=${l=>l.preventDefault()}
        @click=${()=>this.selectAppointment(e)}
      >
        <span class="tree-toolbar__suggestion-title">${a}</span>
        ${n?p`<span class="tree-toolbar__suggestion-date">${n}</span>`:m}
      </button>
    `}getSuggestionId(e){return`xima-calendar-appointment-suggestion-${e}`}selectAppointment(e){if(e.id===void 0)return;let t={id:e.id,start:e.start};this.eventBus.dispatchEvent(new CustomEvent("xima-calendar-appointment-search-select",{detail:t})),this.clearSearch(),this.requestUpdate()}clearSearch(){this.searchTimer!==null&&(window.clearTimeout(this.searchTimer),this.searchTimer=null),this.searchTerm="",this.activeResultIndex=-1,this.appointments=[],this.searchLoading=!1,this.searchRequestId++}scheduleSearch(){this.searchTimer!==null&&window.clearTimeout(this.searchTimer);let e=this.searchTerm.trim();if(!e){this.searchLoading=!1,this.requestUpdate();return}let t=++this.searchRequestId;this.searchLoading=!0,this.requestUpdate(),this.searchTimer=window.setTimeout(()=>{this.searchTimer=null,this.loadSearchResults(e,t)},r.SEARCH_DEBOUNCE_MS)}async loadSearchResults(e,t){let a=this.appointmentSearchUrl;if(!a){this.searchLoading=!1,this.requestUpdate();return}let n=new URL(a,document.location.origin);n.searchParams.set("q",e);let s=this.eventBus.ximaCalendarFilterState?.filters;s&&n.searchParams.set("filters",JSON.stringify(s));try{let l=await fetch(n,{credentials:"same-origin"});if(!l.ok)throw new Error("Appointment search failed");let o=await l.json();if(t!==this.searchRequestId)return;this.appointments=Array.isArray(o.results)?o.results:[]}catch(l){t===this.searchRequestId&&(this.appointments=[],console.error("Appointment search failed",l))}finally{t===this.searchRequestId&&(this.searchLoading=!1,this.requestUpdate())}}isPastAppointment(e){let t=e.end??e.start;if(!t)return!1;let a=t instanceof Date?t:new Date(t);return!Number.isNaN(a.getTime())&&a.getTime()<Date.now()}};customElements.define("xima-calendar-filter-toolbar",T);import{html as k,LitElement as X,nothing as Z}from"lit";function w(r,i){let e=new Set(i);for(let t of r)e.has(t.value)&&S(r,t.value).forEach(a=>{e.add(a)});return[...r].reverse().forEach(t=>{let a=S(r,t.value);a.length!==0&&(a.every(n=>e.has(n))?e.add(t.value):e.delete(t.value))}),r.filter(t=>e.has(t.value)).map(t=>t.value)}function R(r,i,e,t){let a=S(i,e),n=new Set(r);return t?(n.add(e),a.forEach(s=>{n.add(s)})):(n.delete(e),a.forEach(s=>{n.delete(s)}),G(i,e).forEach(s=>{n.delete(s)})),w(i,[...n])}function S(r,i){let e=[],t=[i];for(;t.length>0;){let a=t.pop();if(a!==void 0)for(let n of r)n.parentUid===a&&(e.push(n.value),t.push(n.value))}return e}function G(r,i){let e=[],t=i;for(;;){let a=r.find(n=>n.value===t);if(!a||a.parentUid===null)return e;e.push(a.parentUid),t=a.parentUid}}function U(r,i,e){return{...r,[i]:e}}var _=class extends X{constructor(){super(...arguments);this.identifier="";this.items=[];this.activeItems=[];this.expandedItems={}}static{this.properties={identifier:{attribute:!1},items:{attribute:!1},activeItems:{attribute:!1},expandedItems:{attribute:!1}}}createRenderRoot(){return this}render(){return k`
      <div class="xima-calendar-filter__tree">
        ${this.renderTreeNodes(null)}
      </div>
    `}renderTreeNodes(e){return this.items.filter(a=>a.parentUid===e).map(a=>{let n=this.items.some(o=>o.parentUid===a.value),s=this.expandedItems[String(a.value)]??!1,l=this.activeItems.includes(a.value);return k`
        <div class="xima-calendar-filter__tree-item">
          <div class="xima-calendar-filter__tree-node">
            <button
              type="button"
              class=${n?"xima-calendar-filter__tree-toggle":"xima-calendar-filter__tree-toggle xima-calendar-filter__tree-toggle--empty"}
              aria-expanded=${s}
              aria-hidden=${!n}
              tabindex=${n?"0":"-1"}
              @click=${()=>this.handleExpansionChange(a.value,!s)}
            >
              <typo3-backend-icon
                identifier=${s?"actions-chevron-down":"actions-chevron-end"}
                size="small"
              ></typo3-backend-icon>
            </button>

            <label class="form-check">
              <input
                class=${a.neutral?"xima-calendar-filter__tree-checkbox xima-calendar-filter__tree-checkbox--neutral":"xima-calendar-filter__tree-checkbox"}
                type="checkbox"
                .checked=${l}
                style=${a.color?`--xima-tree-item-color: ${a.color}`:""}
                @change=${o=>this.handleSelectionChange(a.value,o.target.checked)}
              />

              <span class="form-check-label">
        ${a.label}
      </span>
            </label>

          </div>

          ${n&&s?k`
              <div class="xima-calendar-filter__tree-children">
                ${this.renderTreeNodes(a.value)}
              </div>
            `:Z}
        </div>
      `})}handleSelectionChange(e,t){this.activeItems=R(this.activeItems,this.items,e,t),this.dispatchEvent(new CustomEvent("tree-state-change",{detail:{identifier:this.identifier,activeItems:this.activeItems,expandedItems:this.expandedItems},bubbles:!0}))}handleExpansionChange(e,t){this.expandedItems=U(this.expandedItems,e,t),this.dispatchEvent(new CustomEvent("tree-state-change",{detail:{identifier:this.identifier,activeItems:this.activeItems,expandedItems:this.expandedItems},bubbles:!0}))}};customElements.define("xima-calendar-filter-tree",_);import{html as h,LitElement as ee,nothing as V}from"lit";var E=class extends ee{constructor(){super(...arguments);this.identifier="";this.items=[];this.activeItems=[]}static{this.properties={identifier:{attribute:!1},items:{attribute:!1},activeItems:{attribute:!1}}}createRenderRoot(){return this}render(){return h`
      <div class="xima-calendar-filter__checkbox-list ${this.identifier==="statuses"?"xima-calendar-filter__checkbox-list--statuses":""} ${this.hasAppearance()?"xima-calendar-filter__checkbox-list--with-appearance":""}">
          ${this.items.map(e=>h`
          <label class="form-check">
            <input
              class="form-check-input"
              type="checkbox"
              value=${e.value}
              .checked=${this.activeItems.includes(e.value)}
              @change=${t=>this.handleChange(e.value,t.target.checked)}
            />
            <span class="form-check-label xima-calendar-filter__checkbox-label">
              ${e.icon?h`
                    <typo3-backend-icon
                      identifier=${e.icon}
                      size="small"
                    ></typo3-backend-icon>
                  `:V}
              ${e.label}
            </span>
            ${e.marker?h`<span class="xima-calendar-filter__checkbox-appearance xima-calendar-filter__checkbox-appearance--marker">
                  ${e.marker}
                </span>`:e.appearance?h`<span
                  class="xima-calendar-filter__checkbox-appearance ${this.getItemClass(e.appearance)}"
                  aria-hidden="true"
                ></span>`:this.identifier==="statuses"?h`<span
                    class="xima-calendar-filter__checkbox-appearance xima-calendar-filter__checkbox-appearance--empty"
                    aria-hidden="true"
                  ></span>`:V}
          </label>
        `)}
      </div>
    `}handleChange(e,t){this.dispatchEvent(new CustomEvent("checkbox-list-change",{detail:{identifier:this.identifier,value:e,selected:t},bubbles:!0,composed:!0}))}getItemClass(e){return e?`xima-calendar-filter__checkbox-appearance--${e}`:""}hasAppearance(){return this.items.some(e=>!!(e.appearance||e.marker))}};customElements.define("xima-calendar-filter-checkbox-list",E);import{html as g,LitElement as te,nothing as b}from"lit";function F(r){let i=r.getFullYear(),e=String(r.getMonth()+1).padStart(2,"0"),t=String(r.getDate()).padStart(2,"0");return`${i}-${e}-${t}`}function P(r){let i=/^(\d{4})-(\d{2})-(\d{2})$/.exec(r);return i?new Date(Number(i[1]),Number(i[2])-1,Number(i[3])):new Date(r)}var u={mainDateChange:"xima-calendar-main-date-change",navigate:"xima-calendar-mini-calendar-navigate",dateChange:"xima-calendar-mini-calendar-date-change",ready:"xima-calendar-mini-calendar-ready"};var W={sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6},N=r=>W[r.trim().toLowerCase()]??W.monday,f=(r,i)=>(r.getDay()-i+7)%7;var A=3,ae=5,$=class extends te{constructor(){super(...arguments);this.firstDay="monday";this.labels=null;this.displayedMonth=this.startOfMonth(new Date);this.mainViewType="";this.mainViewDate=this.startOfDay(new Date);this.handleMainCalendarDateChange=e=>{let t=e.detail,a=t?.date;if(!a)return;let n=P(a);Number.isNaN(n.getTime())||(this.displayedMonth=this.startOfMonth(n),this.mainViewDate=this.startOfDay(n),this.mainViewType=t?.viewType??"",this.requestUpdate())}}static{this.properties={firstDay:{attribute:!1},labels:{attribute:!1}}}get topWindow(){return window.top??window}connectedCallback(){super.connectedCallback(),this.topWindow.addEventListener(u.mainDateChange,this.handleMainCalendarDateChange),this.topWindow.dispatchEvent(new CustomEvent(u.ready))}disconnectedCallback(){this.topWindow.removeEventListener(u.mainDateChange,this.handleMainCalendarDateChange),super.disconnectedCallback()}createRenderRoot(){return this}render(){let e=this.getLocale(),t=new Intl.DateTimeFormat(e,{month:"long"}).format(this.displayedMonth);return g`
      <div class="xima-calendar-filter__mini-calendar-header">
        <button
          type="button"
          class="xima-calendar-filter__mini-calendar-navigation"
          aria-label=${this.labels?.previousMonth??b}
          @click=${()=>this.changeMonth(-1)}
        >‹</button>
        <div class="xima-calendar-filter__mini-calendar-title">
          <h3>${t}</h3>
          <span class="xima-calendar-filter__mini-calendar-year-select">
            <select
              class="xima-calendar-filter__mini-calendar-year"
              name="calendar-year"
              aria-label=${this.labels?.selectYear??b}
              value=${String(this.displayedMonth.getFullYear())}
              @change=${a=>this.changeYear(a)}
            >
              ${this.getYearOptions().map(a=>g`
                <option
                  value=${a}
                  ?selected=${a===this.displayedMonth.getFullYear()}
                >${a}</option>
              `)}
            </select>
          </span>
        </div>
        <button
          type="button"
          class="xima-calendar-filter__mini-calendar-navigation"
          aria-label=${this.labels?.nextMonth??b}
          @click=${()=>this.changeMonth(1)}
        >›</button>
      </div>

      <div class="xima-calendar-filter__mini-calendar-weekdays" aria-hidden="true">
        ${this.getWeekdays(e).map(a=>g`<span>${a}</span>`)}
      </div>

      <div class="xima-calendar-filter__mini-calendar-grid">
        ${this.getDays().map(a=>g`
          <button
            type="button"
            class=${this.getDayClass(a)}
            aria-current=${a.isToday?"date":b}
            aria-label=${this.getDateLabel(a.date,e)}
            @click=${()=>this.selectDate(a.date)}
          >${a.day}</button>
        `)}
      </div>
    `}getLocale(){return window.top.TYPO3?.settings?.ximaCalendar?.locale??document.documentElement.lang??navigator.language}getFirstDay(){return N(this.firstDay)}getWeekdays(e){let t=new Intl.DateTimeFormat(e,{weekday:"short"}),a=new Date(2024,0,1);return a.setDate(a.getDate()-f(a,this.getFirstDay())),Array.from({length:7},(n,s)=>t.format(new Date(a.getFullYear(),a.getMonth(),a.getDate()+s)).charAt(0).toUpperCase())}getYearOptions(){let e=new Date().getFullYear();return Array.from({length:A+ae+1},(t,a)=>e-A+a)}getDays(){let e=this.startOfMonth(this.displayedMonth),t=f(e,this.getFirstDay()),a=new Date(e.getFullYear(),e.getMonth()+1,0).getDate(),n=Math.ceil((t+a)/7),s=this.startOfDay(new Date);return Array.from({length:n*7},(l,o)=>{let c=new Date(e);return c.setDate(e.getDate()+o-t),{date:c,day:c.getDate(),isCurrentMonth:c.getMonth()===this.displayedMonth.getMonth(),isToday:this.isSameDay(c,s),isInDisplayedWeek:this.mainViewType==="timeGridWeek"&&this.isSameDay(this.startOfMiniWeek(c),this.startOfMiniWeek(this.mainViewDate))}})}getDayClass(e){return["xima-calendar-filter__mini-calendar-day",e.isCurrentMonth?"":"xima-calendar-filter__mini-calendar-day--outside",e.isToday?"xima-calendar-filter__mini-calendar-day--today":"",e.isInDisplayedWeek?"xima-calendar-filter__mini-calendar-day--current-week":""].filter(Boolean).join(" ")}getDateLabel(e,t){return new Intl.DateTimeFormat(t,{dateStyle:"full"}).format(e)}changeMonth(e){let t=new Date(this.displayedMonth.getFullYear(),this.displayedMonth.getMonth()+e,1);this.navigateToMonth(t,e)}changeYear(e){let t=Number(e.target.value);if(!Number.isInteger(t))return;let a=t<this.displayedMonth.getFullYear()?-1:1;this.navigateToMonth(new Date(t,this.displayedMonth.getMonth(),1),a)}navigateToMonth(e,t){this.displayedMonth=this.startOfMonth(e),this.mainViewDate=this.startOfDay(e),this.requestUpdate(),this.topWindow.dispatchEvent(new CustomEvent(u.navigate,{detail:{direction:t<0?"prev":"next",date:e.toISOString()}}))}selectDate(e){let t=this.startOfDay(e);this.displayedMonth=this.startOfMonth(e),this.mainViewDate=t,this.dispatchEvent(new CustomEvent("mini-calendar-date-change",{bubbles:!0,composed:!0,detail:{date:F(this.startOfDay(e))}})),this.topWindow.dispatchEvent(new CustomEvent(u.dateChange,{detail:{date:F(this.startOfDay(e))}})),this.requestUpdate()}startOfMonth(e){return new Date(e.getFullYear(),e.getMonth(),1)}startOfDay(e){return new Date(e.getFullYear(),e.getMonth(),e.getDate())}startOfMiniWeek(e){let t=this.startOfDay(e),a=f(t,this.getFirstDay());return t.setDate(t.getDate()-a),t}isSameDay(e,t){return e.getFullYear()===t.getFullYear()&&e.getMonth()===t.getMonth()&&e.getDate()===t.getDate()}};customElements.define("xima-calendar-filter-mini-calendar",$);import re from"@typo3/core/ajax/ajax-request.js";var v=class{constructor(i){this.url=i;this.saveQueue=Promise.resolve()}save(i){let e={sections:{...i.sections},checkboxLists:Object.fromEntries(Object.entries(i.checkboxLists).map(([t,a])=>[t,[...a]])),trees:Object.fromEntries(Object.entries(i.trees).map(([t,a])=>[t,{activeItems:[...a.activeItems],expandedItems:{...a.expandedItems}}]))};this.saveQueue=this.saveQueue.catch(()=>{}).then(async()=>{try{await(await new re(this.url).post(JSON.stringify(e),{headers:{"Content-Type":"application/json"}})).resolve()}catch(t){console.error("Calendar filter state could not be saved",t)}})}};import ie from"@typo3/core/ajax/ajax-request.js";async function j(r){return(await new ie(r).get()).resolve()}function Y(r){if(!r||typeof r!="object")return!1;let i=r,e=i.filters,t=i.filterColors,a=i.firstDay,n=i.locale,s=i.appointmentSearchUrl,l=i.colorSource,o=i.state,c=i.labels;if(i.success!==!0||!e||typeof e!="object"||!t||typeof t!="object"||typeof a!="string"||typeof n!="string"||typeof s!="string"||typeof l!="string"||!o||typeof o!="object"||!c||typeof c!="object")return!1;let d=o;return!!e&&typeof e=="object"&&!!t&&typeof t=="object"&&typeof l=="string"&&!!d.checkboxLists&&typeof d.checkboxLists=="object"&&!!d.trees&&typeof d.trees=="object"&&!!d.sections&&typeof d.sections=="object"}function q(r,i){let{identifier:e,value:t,selected:a}=i;return{...r,checkboxLists:{...r.checkboxLists,[e]:a?[...new Set([...r.checkboxLists[e]??[],t])]:(r.checkboxLists[e]??[]).filter(n=>n!==t)}}}function B(r,i){return{...r,trees:{...r.trees,[i.identifier]:{activeItems:[...i.activeItems],expandedItems:{...i.expandedItems}}}}}function H(r){let i=Object.fromEntries(Object.entries(r.trees).map(([e,t])=>[e,[...t.activeItems]]));return Object.entries(r.checkboxLists).forEach(([e,t])=>{i[e]=[...t]}),{filters:i}}var se="xima-calendar-filter-element",I=class extends ne{constructor(){super(...arguments);this.filterConfiguration=null;this.appointmentSearchUrl="";this.locale="en";this.filterColors={};this.firstDay="monday";this.colorSource="";this.filterState=null;this.filterLabels=null;this.filterLoadError=!1;this.filterStatePersistence=null}connectedCallback(){super.connectedCallback();let e=window.top,t=e.TYPO3?.settings?.ajaxUrls?.xima_calendar_filter_state??e.TYPO3?.settings?.ximaCalendar?.filterStateUrl;t&&(this.filterStatePersistence=new v(t)),this.loadFilterConfiguration()}createRenderRoot(){return this}render(){return y`
      <link rel="stylesheet" href="${new URL("../../Css/calendar-filter.css",import.meta.url).href}">

      <div class="xima-calendar-filter">
        <xima-calendar-filter-toolbar
          .labels=${this.filterLabels}
          .appointmentSearchUrl=${this.appointmentSearchUrl}
          .locale=${this.locale}
        ></xima-calendar-filter-toolbar>

        <div class="xima-calendar-filter__body">
          ${this.filterConfiguration===null?C:Object.values(this.filterConfiguration).map(e=>this.renderFilter(e))}
        </div>

        ${this.filterLabels===null?C:y`
          <section
            class="xima-calendar-filter__mini-calendar"
            aria-label=${this.filterLabels.miniCalendar}
          >
            <xima-calendar-filter-mini-calendar
              .firstDay=${this.firstDay}
              .labels=${this.filterLabels}
            ></xima-calendar-filter-mini-calendar>
          </section>
        `}
      </div>
    `}renderTreeFilter(e){if(e.items.length===0)return C;let t=this.filterState?.trees[e.identifier]??{activeItems:[],expandedItems:{}},a=e.supportsColorCoding&&e.identifier===this.colorSource,n=e.items.map(s=>{let l=a&&!s.hasOwnEntries&&!this.filterColors[e.identifier]?.[String(s.value)];return{...s,color:a&&!l?L(e.identifier,s.value,this.filterColors):void 0,neutral:l}});return y`
      <section class="xima-calendar-filter__section">
        <details
          .open=${this.filterState?.sections[e.identifier]??!0}
          @toggle=${s=>this.handleSectionToggle(e.identifier,s)}
        >
          <summary>
            <span class="xima-calendar-filter__section-toggle" aria-hidden="true"></span>
            <h3>${e.title}</h3>
          </summary>

          <xima-calendar-filter-tree
            .identifier=${e.identifier}
            .items=${n}
            .activeItems=${t.activeItems}
            .expandedItems=${t.expandedItems}
            @tree-state-change=${this.handleTreeStateChange}
          ></xima-calendar-filter-tree>
        </details>
      </section>
    `}renderFilter(e){return e.type==="tree"?this.renderTreeFilter(e):this.renderCheckboxListFilter(e)}handleTreeStateChange(e){this.filterState!==null&&this.updateFilterState(t=>B(t,e.detail))}renderCheckboxListFilter(e){if(e.items.length===0)return C;let t=this.filterState?.checkboxLists[e.identifier]??[];return y`
      <section class="xima-calendar-filter__section">
        <details
          .open=${this.filterState?.sections[e.identifier]??!0}
          @toggle=${a=>this.handleSectionToggle(e.identifier,a)}
        >
          <summary>
            <span class="xima-calendar-filter__section-toggle" aria-hidden="true"></span>
            <h3>${e.title}</h3>
          </summary>
          <xima-calendar-filter-checkbox-list
            .identifier=${e.identifier}
            .items=${e.items}
            .activeItems=${t}
            @checkbox-list-change=${this.handleCheckboxListChange}
          ></xima-calendar-filter-checkbox-list>
        </details>
      </section>
    `}async loadFilterConfiguration(){let e=window.top,t=e.TYPO3?.settings?.ajaxUrls?.xima_calendar_filter_options??e.TYPO3?.settings?.ximaCalendar?.filterOptionsUrl;if(!t){console.error("Calendar filter URL is not available"),this.filterLoadError=!0,this.requestUpdate();return}try{let a=await j(t);if(!Y(a))throw new Error("Filter configuration could not be loaded");this.filterConfiguration=a.filters,this.filterColors=a.filterColors,this.firstDay=a.firstDay,this.locale=a.locale,this.appointmentSearchUrl=a.appointmentSearchUrl,this.colorSource=a.colorSource,this.filterState=this.normalizeTreeSelections(a.state,a.filters),this.filterLabels=a.labels,this.publishFilterConfiguration(),this.publishFilterState()}catch(a){console.error("Calendar filter configuration could not be loaded",a),this.filterLoadError=!0}this.requestUpdate()}normalizeTreeSelections(e,t){let a=Object.fromEntries(Object.entries(e.trees).map(([n,s])=>{let l=t[n];return!l||l.type!=="tree"?[n,s]:[n,{...s,activeItems:w(l.items,s.activeItems)}]}));return{...e,trees:a}}handleCheckboxListChange(e){this.filterState!==null&&this.updateFilterState(t=>q(t,e.detail))}handleSectionToggle(e,t){let a=t.currentTarget;!(a instanceof HTMLDetailsElement)||this.filterState===null||this.updateFilterState(n=>({...n,sections:{...n.sections,[e]:a.open}}))}publishFilterConfiguration(){if(this.filterConfiguration===null)return;let e=window.top;e.ximaCalendarFilterConfiguration=this.filterConfiguration,e.dispatchEvent(new CustomEvent("xima-calendar-filter-configuration-loaded",{bubbles:!0,composed:!0,detail:this.filterConfiguration}))}publishFilterState(){if(this.filterState===null)return;let e=H(this.filterState),t=window.top;t.ximaCalendarFilterState=e,t.dispatchEvent(new CustomEvent("xima-calendar-filter-changed",{bubbles:!0,composed:!0,detail:e}))}dispatchFilterChange(){this.publishFilterState(),this.requestUpdate(),this.filterState!==null&&this.filterStatePersistence?.save(this.filterState)}updateFilterState(e){this.filterState!==null&&(this.filterState=e(this.filterState),this.dispatchFilterChange())}};customElements.define(se,I);export{I as CalendarFilterElement,se as navigationComponentName};
