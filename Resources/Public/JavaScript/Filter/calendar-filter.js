import{html as x,LitElement as ne,nothing as D}from"lit";var I=(i,r,e={})=>{let t=e[i]?.[String(r)];if(t)return t;let a=[...`${i}:${r}`].reduce((l,s)=>l*31+s.charCodeAt(0)>>>0,0);return`hsl(${Math.round(a*137.508%360)} 68% 46%)`};import{html as m,LitElement as Q,nothing as f}from"lit";var z=i=>{if(typeof i=="string")return i;if(!i)return"";if("domNodes"in i)return i.domNodes.map(e=>e.textContent??"").join("").trim();if(!("html"in i))return"";let r=document.createElement("template");return r.innerHTML=i.html,r.content.textContent?.trim()??""},M=i=>{if(!i)return null;let r=i instanceof Date?new Date(i.getTime()):new Date(i);return Number.isNaN(r.getTime())?null:r},T=(i,r)=>{try{return new Intl.DateTimeFormat(i.replace("_","-").split(".")[0]||"en",r)}catch{return new Intl.DateTimeFormat("en",r)}},S={day:"2-digit",month:"2-digit",year:"numeric"},O={hour:"2-digit",minute:"2-digit"},J=(i,r)=>i.getFullYear()===r.getFullYear()&&i.getMonth()===r.getMonth()&&i.getDate()===r.getDate(),G=(i,r)=>{let e=M(i.start);if(!e)return"";let t=T(r,i.allDay===!0?S:{...S,...O}),a=t.format(e),n=M(i.end);if(!n)return a;if(i.allDay===!0&&n.setDate(n.getDate()-1),i.allDay!==!0&&J(e,n)){let s=T(r,S).format(e),o=T(r,O);return`${s}, ${o.format(e)} \u2013 ${o.format(n)}`}let l=t.format(n);return a===l?a:`${a} \u2013 ${l}`},w=class i extends Q{constructor(){super(...arguments);this.labels=null;this.appointmentSearchUrl="";this.locale="en";this.appointments=[];this.searchTerm="";this.activeResultIndex=-1;this.eventBus=window.top;this.searchTimer=null;this.searchRequestId=0;this.searchLoading=!1;this.handleSearchInput=e=>{this.searchTerm=e.target.value,this.activeResultIndex=-1,this.appointments=[],this.scheduleSearch()};this.handleSearchKeydown=e=>{let t=this.getSearchResults();if(e.key==="Escape"){this.clearSearch(),this.requestUpdate();return}if(t.length!==0){if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();let a=e.key==="ArrowDown"?1:-1;this.activeResultIndex=(this.activeResultIndex+a+t.length)%t.length,this.requestUpdate();return}e.key==="Enter"&&(e.preventDefault(),this.selectAppointment(t[this.activeResultIndex]??t[0]))}}}static{this.properties={labels:{attribute:!1},appointmentSearchUrl:{attribute:!1},locale:{attribute:!1}}}static{this.SEARCH_DEBOUNCE_MS=180}disconnectedCallback(){this.searchTimer!==null&&(window.clearTimeout(this.searchTimer),this.searchTimer=null),this.searchRequestId++,super.disconnectedCallback()}createRenderRoot(){return this}render(){let e=this.labels?.search??f,t=this.searchTerm.trim()!=="";return m`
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
              aria-activedescendant=${this.activeResultIndex>=0?this.getSuggestionId(this.activeResultIndex):f}
              .value=${this.searchTerm}
              @input=${this.handleSearchInput}
              @keydown=${this.handleSearchKeydown}
            />

            ${t&&!this.searchLoading?this.renderSuggestions():f}
          </div>
        </div>
      </div>
    `}renderSuggestions(){let e=this.getSearchResults();return m`
      <div
        id="xima-calendar-appointment-suggestions"
        class="tree-toolbar__suggestions"
        role="listbox"
      >
        ${e.length>0?e.map((t,a)=>this.renderSuggestion(t,a)):m`
            <div class="tree-toolbar__suggestions-empty">
              ${this.labels?.searchNoResults??f}
            </div>
          `}
      </div>
    `}getSearchResults(){return this.searchTerm.trim()?this.appointments:[]}renderSuggestion(e,t){let a=z(e.title)||(this.labels?.searchUntitled??""),n=G(e,this.locale),l=this.isPastAppointment(e);return m`
      <button
        type="button"
        id=${this.getSuggestionId(t)}
        class=${l?"tree-toolbar__suggestion tree-toolbar__suggestion--past":"tree-toolbar__suggestion"}
        role="option"
        aria-selected=${t===this.activeResultIndex}
        @mousedown=${s=>s.preventDefault()}
        @click=${()=>this.selectAppointment(e)}
      >
        <span class="tree-toolbar__suggestion-title">${a}</span>
        ${n?m`<span class="tree-toolbar__suggestion-date">${n}</span>`:f}
      </button>
    `}getSuggestionId(e){return`xima-calendar-appointment-suggestion-${e}`}selectAppointment(e){if(e.id===void 0)return;let t={id:e.id,start:e.start};this.eventBus.dispatchEvent(new CustomEvent("xima-calendar-appointment-search-select",{detail:t})),this.clearSearch(),this.requestUpdate()}clearSearch(){this.searchTimer!==null&&(window.clearTimeout(this.searchTimer),this.searchTimer=null),this.searchTerm="",this.activeResultIndex=-1,this.appointments=[],this.searchLoading=!1,this.searchRequestId++}scheduleSearch(){this.searchTimer!==null&&window.clearTimeout(this.searchTimer);let e=this.searchTerm.trim();if(!e){this.searchLoading=!1,this.requestUpdate();return}let t=++this.searchRequestId;this.searchLoading=!0,this.requestUpdate(),this.searchTimer=window.setTimeout(()=>{this.searchTimer=null,this.loadSearchResults(e,t)},i.SEARCH_DEBOUNCE_MS)}async loadSearchResults(e,t){let a=this.appointmentSearchUrl;if(!a){this.searchLoading=!1,this.requestUpdate();return}let n=new URL(a,document.location.origin);n.searchParams.set("q",e);let l=this.eventBus.ximaCalendarFilterState?.filters;l&&n.searchParams.set("filters",JSON.stringify(l));try{let s=await fetch(n,{credentials:"same-origin"});if(!s.ok)throw new Error("Appointment search failed");let o=await s.json();if(t!==this.searchRequestId)return;this.appointments=Array.isArray(o.results)?o.results:[]}catch(s){t===this.searchRequestId&&(this.appointments=[],console.error("Appointment search failed",s))}finally{t===this.searchRequestId&&(this.searchLoading=!1,this.requestUpdate())}}isPastAppointment(e){let t=e.end??e.start;if(!t)return!1;let a=t instanceof Date?t:new Date(t);return!Number.isNaN(a.getTime())&&a.getTime()<Date.now()}};customElements.define("xima-calendar-filter-toolbar",w);import{html as g,LitElement as Z,nothing as k}from"lit";function R(i,r,e){return e?[...new Set([...i,r])]:i.filter(t=>t!==r)}function X(i,r){let e=[],t=[r];for(;t.length>0;){let a=t.pop();if(a!==void 0)for(let n of i)n.parentUid===a&&(e.push(n.value),t.push(n.value))}return e}function V(i,r,e,t){let a=X(r,e);return t?[...new Set([...i,...a])]:i.filter(n=>!a.includes(n))}function U(i,r,e){return{...i,[r]:e}}var _=class extends Z{constructor(){super(...arguments);this.identifier="";this.treeTitle="";this.actionLabels=null;this.items=[];this.activeItems=[];this.expandedItems={};this.openActionValue=null}static{this.properties={identifier:{attribute:!1},treeTitle:{attribute:!1},actionLabels:{attribute:!1},items:{attribute:!1},activeItems:{attribute:!1},expandedItems:{attribute:!1}}}createRenderRoot(){return this}render(){let e=this.getLanguageLabel("filter.moreActions","More actions"),t=this.getLanguageLabel("filter.selectAllChildren","Select all nested ###name###"),a=this.getLanguageLabel("filter.deselectAllChildren","Deselect all nested ###name###");return g`
      <div class="xima-calendar-filter__tree">
        ${this.renderTreeNodes(null,e,t,a)}
      </div>
    `}renderTreeNodes(e,t,a,n){return this.items.filter(s=>s.parentUid===e).map(s=>{let o=this.items.some(d=>d.parentUid===s.value),c=this.expandedItems[String(s.value)]??!1,u=this.activeItems.includes(s.value);return g`
        <div class="xima-calendar-filter__tree-item">
          <div class="xima-calendar-filter__tree-node">
            <button
              type="button"
              class=${o?"xima-calendar-filter__tree-toggle":"xima-calendar-filter__tree-toggle xima-calendar-filter__tree-toggle--empty"}
              aria-expanded=${c}
              aria-hidden=${!o}
              tabindex=${o?"0":"-1"}
              @click=${()=>this.handleExpansionChange(s.value,!c)}
            >
              <typo3-backend-icon
                identifier=${c?"actions-chevron-down":"actions-chevron-end"}
                size="small"
              ></typo3-backend-icon>
            </button>

            <label class="form-check">
              <input
                class=${s.neutral?"xima-calendar-filter__tree-checkbox xima-calendar-filter__tree-checkbox--neutral":"xima-calendar-filter__tree-checkbox"}
                type="checkbox"
                .checked=${u}
                style=${s.color?`--xima-tree-item-color: ${s.color}`:""}
                @change=${d=>this.handleSelectionChange(s.value,d.target.checked)}
              />

              <span class="form-check-label">
        ${s.label}
      </span>
            </label>

            ${o?g`
                <div class="xima-calendar-filter__tree-actions">
                  <button
                    type="button"
                    class="xima-calendar-filter__tree-actions-toggle"
                    aria-label=${t}
                    aria-haspopup="menu"
                    aria-expanded=${this.openActionValue===s.value}
                    title=${t}
                    @click=${d=>{d.stopPropagation(),this.toggleActionMenu(s.value)}}
                  >
                    <span aria-hidden="true"></span>
                    <span aria-hidden="true"></span>
                    <span aria-hidden="true"></span>
                  </button>

                  ${this.openActionValue===s.value?g`
                      <div
                        class="xima-calendar-filter__tree-actions-menu"
                        role="menu"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          @click=${d=>{d.stopPropagation(),this.handleDescendantSelection(s.value,!0)}}
                        >${a}</button>
                        <button
                          type="button"
                          role="menuitem"
                          @click=${d=>{d.stopPropagation(),this.handleDescendantSelection(s.value,!1)}}
                        >${n}</button>
                      </div>
                    `:k}
                </div>
              `:k}
          </div>

          ${o&&c?g`
              <div class="xima-calendar-filter__tree-children">
                ${this.renderTreeNodes(s.value,t,a,n)}
              </div>
            `:k}
        </div>
      `})}getLanguageLabel(e,t){let a=e.replace("filter.","");return(this.actionLabels?.[a]??t).replace("###name###",this.treeTitle)}handleSelectionChange(e,t){this.activeItems=R(this.activeItems,e,t),this.dispatchEvent(new CustomEvent("tree-state-change",{detail:{identifier:this.identifier,activeItems:this.activeItems,expandedItems:this.expandedItems},bubbles:!0}))}toggleActionMenu(e){this.openActionValue=this.openActionValue===e?null:e,this.requestUpdate()}handleDescendantSelection(e,t){this.activeItems=V(this.activeItems,this.items,e,t),this.openActionValue=null,this.dispatchEvent(new CustomEvent("tree-state-change",{detail:{identifier:this.identifier,activeItems:this.activeItems,expandedItems:this.expandedItems},bubbles:!0}))}handleExpansionChange(e,t){this.expandedItems=U(this.expandedItems,e,t),this.dispatchEvent(new CustomEvent("tree-state-change",{detail:{identifier:this.identifier,activeItems:this.activeItems,expandedItems:this.expandedItems},bubbles:!0}))}};customElements.define("xima-calendar-filter-tree",_);import{html as h,LitElement as ee,nothing as A}from"lit";var $=class extends ee{constructor(){super(...arguments);this.identifier="";this.items=[];this.activeItems=[]}static{this.properties={identifier:{attribute:!1},items:{attribute:!1},activeItems:{attribute:!1}}}createRenderRoot(){return this}render(){return h`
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
                  `:A}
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
                  ></span>`:A}
          </label>
        `)}
      </div>
    `}handleChange(e,t){this.dispatchEvent(new CustomEvent("checkbox-list-change",{detail:{identifier:this.identifier,value:e,selected:t},bubbles:!0,composed:!0}))}getItemClass(e){return e?`xima-calendar-filter__checkbox-appearance--${e}`:""}hasAppearance(){return this.items.some(e=>!!(e.appearance||e.marker))}};customElements.define("xima-calendar-filter-checkbox-list",$);import{html as v,LitElement as te,nothing as y}from"lit";function E(i){let r=i.getFullYear(),e=String(i.getMonth()+1).padStart(2,"0"),t=String(i.getDate()).padStart(2,"0");return`${r}-${e}-${t}`}function P(i){let r=/^(\d{4})-(\d{2})-(\d{2})$/.exec(i);return r?new Date(Number(r[1]),Number(r[2])-1,Number(r[3])):new Date(i)}var p={mainDateChange:"xima-calendar-main-date-change",navigate:"xima-calendar-mini-calendar-navigate",dateChange:"xima-calendar-mini-calendar-date-change",ready:"xima-calendar-mini-calendar-ready"};var W={sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6},N=i=>W[i.trim().toLowerCase()]??W.monday,b=(i,r)=>(i.getDay()-r+7)%7;var Y=3,ae=5,F=class extends te{constructor(){super(...arguments);this.firstDay="monday";this.labels=null;this.displayedMonth=this.startOfMonth(new Date);this.mainViewType="";this.mainViewDate=this.startOfDay(new Date);this.handleMainCalendarDateChange=e=>{let t=e.detail,a=t?.date;if(!a)return;let n=P(a);Number.isNaN(n.getTime())||(this.displayedMonth=this.startOfMonth(n),this.mainViewDate=this.startOfDay(n),this.mainViewType=t?.viewType??"",this.requestUpdate())}}static{this.properties={firstDay:{attribute:!1},labels:{attribute:!1}}}get topWindow(){return window.top??window}connectedCallback(){super.connectedCallback(),this.topWindow.addEventListener(p.mainDateChange,this.handleMainCalendarDateChange),this.topWindow.dispatchEvent(new CustomEvent(p.ready))}disconnectedCallback(){this.topWindow.removeEventListener(p.mainDateChange,this.handleMainCalendarDateChange),super.disconnectedCallback()}createRenderRoot(){return this}render(){let e=this.getLocale(),t=new Intl.DateTimeFormat(e,{month:"long"}).format(this.displayedMonth);return v`
      <div class="xima-calendar-filter__mini-calendar-header">
        <button
          type="button"
          class="xima-calendar-filter__mini-calendar-navigation"
          aria-label=${this.labels?.previousMonth??y}
          @click=${()=>this.changeMonth(-1)}
        >‹</button>
        <div class="xima-calendar-filter__mini-calendar-title">
          <h3>${t}</h3>
          <span class="xima-calendar-filter__mini-calendar-year-select">
            <select
              class="xima-calendar-filter__mini-calendar-year"
              name="calendar-year"
              aria-label=${this.labels?.selectYear??y}
              value=${String(this.displayedMonth.getFullYear())}
              @change=${a=>this.changeYear(a)}
            >
              ${this.getYearOptions().map(a=>v`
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
          aria-label=${this.labels?.nextMonth??y}
          @click=${()=>this.changeMonth(1)}
        >›</button>
      </div>

      <div class="xima-calendar-filter__mini-calendar-weekdays" aria-hidden="true">
        ${this.getWeekdays(e).map(a=>v`<span>${a}</span>`)}
      </div>

      <div class="xima-calendar-filter__mini-calendar-grid">
        ${this.getDays().map(a=>v`
          <button
            type="button"
            class=${this.getDayClass(a)}
            aria-current=${a.isToday?"date":y}
            aria-label=${this.getDateLabel(a.date,e)}
            @click=${()=>this.selectDate(a.date)}
          >${a.day}</button>
        `)}
      </div>
    `}getLocale(){return window.top.TYPO3?.settings?.ximaCalendar?.locale??document.documentElement.lang??navigator.language}getFirstDay(){return N(this.firstDay)}getWeekdays(e){let t=new Intl.DateTimeFormat(e,{weekday:"short"}),a=new Date(2024,0,1);return a.setDate(a.getDate()-b(a,this.getFirstDay())),Array.from({length:7},(n,l)=>t.format(new Date(a.getFullYear(),a.getMonth(),a.getDate()+l)).charAt(0).toUpperCase())}getYearOptions(){let e=new Date().getFullYear();return Array.from({length:Y+ae+1},(t,a)=>e-Y+a)}getDays(){let e=this.startOfMonth(this.displayedMonth),t=b(e,this.getFirstDay()),a=new Date(e.getFullYear(),e.getMonth()+1,0).getDate(),n=Math.ceil((t+a)/7),l=this.startOfDay(new Date);return Array.from({length:n*7},(s,o)=>{let c=new Date(e);return c.setDate(e.getDate()+o-t),{date:c,day:c.getDate(),isCurrentMonth:c.getMonth()===this.displayedMonth.getMonth(),isToday:this.isSameDay(c,l),isInDisplayedWeek:this.mainViewType==="timeGridWeek"&&this.isSameDay(this.startOfMiniWeek(c),this.startOfMiniWeek(this.mainViewDate))}})}getDayClass(e){return["xima-calendar-filter__mini-calendar-day",e.isCurrentMonth?"":"xima-calendar-filter__mini-calendar-day--outside",e.isToday?"xima-calendar-filter__mini-calendar-day--today":"",e.isInDisplayedWeek?"xima-calendar-filter__mini-calendar-day--current-week":""].filter(Boolean).join(" ")}getDateLabel(e,t){return new Intl.DateTimeFormat(t,{dateStyle:"full"}).format(e)}changeMonth(e){let t=new Date(this.displayedMonth.getFullYear(),this.displayedMonth.getMonth()+e,1);this.navigateToMonth(t,e)}changeYear(e){let t=Number(e.target.value);if(!Number.isInteger(t))return;let a=t<this.displayedMonth.getFullYear()?-1:1;this.navigateToMonth(new Date(t,this.displayedMonth.getMonth(),1),a)}navigateToMonth(e,t){this.displayedMonth=this.startOfMonth(e),this.mainViewDate=this.startOfDay(e),this.requestUpdate(),this.topWindow.dispatchEvent(new CustomEvent(p.navigate,{detail:{direction:t<0?"prev":"next",date:e.toISOString()}}))}selectDate(e){let t=this.startOfDay(e);this.displayedMonth=this.startOfMonth(e),this.mainViewDate=t,this.dispatchEvent(new CustomEvent("mini-calendar-date-change",{bubbles:!0,composed:!0,detail:{date:E(this.startOfDay(e))}})),this.topWindow.dispatchEvent(new CustomEvent(p.dateChange,{detail:{date:E(this.startOfDay(e))}})),this.requestUpdate()}startOfMonth(e){return new Date(e.getFullYear(),e.getMonth(),1)}startOfDay(e){return new Date(e.getFullYear(),e.getMonth(),e.getDate())}startOfMiniWeek(e){let t=this.startOfDay(e),a=b(t,this.getFirstDay());return t.setDate(t.getDate()-a),t}isSameDay(e,t){return e.getFullYear()===t.getFullYear()&&e.getMonth()===t.getMonth()&&e.getDate()===t.getDate()}};customElements.define("xima-calendar-filter-mini-calendar",F);import ie from"@typo3/core/ajax/ajax-request.js";var C=class{constructor(r){this.url=r;this.saveQueue=Promise.resolve()}save(r){let e={sections:{...r.sections},checkboxLists:Object.fromEntries(Object.entries(r.checkboxLists).map(([t,a])=>[t,[...a]])),trees:Object.fromEntries(Object.entries(r.trees).map(([t,a])=>[t,{activeItems:[...a.activeItems],expandedItems:{...a.expandedItems}}]))};this.saveQueue=this.saveQueue.catch(()=>{}).then(async()=>{try{await(await new ie(this.url).post(JSON.stringify(e),{headers:{"Content-Type":"application/json"}})).resolve()}catch(t){console.error("Calendar filter state could not be saved",t)}})}};import re from"@typo3/core/ajax/ajax-request.js";async function j(i){return(await new re(i).get()).resolve()}function q(i){if(!i||typeof i!="object")return!1;let r=i,e=r.filters,t=r.filterColors,a=r.firstDay,n=r.locale,l=r.appointmentSearchUrl,s=r.colorSource,o=r.state,c=r.labels;if(r.success!==!0||!e||typeof e!="object"||!t||typeof t!="object"||typeof a!="string"||typeof n!="string"||typeof l!="string"||typeof s!="string"||!o||typeof o!="object"||!c||typeof c!="object")return!1;let u=o;return!!e&&typeof e=="object"&&!!t&&typeof t=="object"&&typeof s=="string"&&!!u.checkboxLists&&typeof u.checkboxLists=="object"&&!!u.trees&&typeof u.trees=="object"&&!!u.sections&&typeof u.sections=="object"}function B(i,r){let{identifier:e,value:t,selected:a}=r;return{...i,checkboxLists:{...i.checkboxLists,[e]:a?[...new Set([...i.checkboxLists[e]??[],t])]:(i.checkboxLists[e]??[]).filter(n=>n!==t)}}}function H(i,r){return{...i,trees:{...i.trees,[r.identifier]:{activeItems:[...r.activeItems],expandedItems:{...r.expandedItems}}}}}function K(i){let r=Object.fromEntries(Object.entries(i.trees).map(([e,t])=>[e,[...t.activeItems]]));return Object.entries(i.checkboxLists).forEach(([e,t])=>{r[e]=[...t]}),{filters:r}}var se="xima-calendar-filter-element",L=class extends ne{constructor(){super(...arguments);this.filterConfiguration=null;this.appointmentSearchUrl="";this.locale="en";this.filterColors={};this.firstDay="monday";this.colorSource="";this.filterState=null;this.filterLabels=null;this.filterLoadError=!1;this.filterStatePersistence=null}connectedCallback(){super.connectedCallback();let e=window.top,t=e.TYPO3?.settings?.ajaxUrls?.xima_calendar_filter_state??e.TYPO3?.settings?.ximaCalendar?.filterStateUrl;t&&(this.filterStatePersistence=new C(t)),this.loadFilterConfiguration()}createRenderRoot(){return this}render(){return x`
      <link rel="stylesheet" href="${new URL("../../Css/calendar-filter.css",import.meta.url).href}">

      <div class="xima-calendar-filter">
        <xima-calendar-filter-toolbar
          .labels=${this.filterLabels}
          .appointmentSearchUrl=${this.appointmentSearchUrl}
          .locale=${this.locale}
        ></xima-calendar-filter-toolbar>

        <div class="xima-calendar-filter__body">
          ${this.filterConfiguration===null?D:Object.values(this.filterConfiguration).map(e=>this.renderFilter(e))}
        </div>

        ${this.filterLabels===null?D:x`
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
    `}renderTreeFilter(e){if(e.items.length===0)return D;let t=this.filterState?.trees[e.identifier]??{activeItems:[],expandedItems:{}},a=e.supportsColorCoding&&e.identifier===this.colorSource,n=e.items.map(l=>{let s=a&&!l.hasOwnEntries&&!this.filterColors[e.identifier]?.[String(l.value)];return{...l,color:a&&!s?I(e.identifier,l.value,this.filterColors):void 0,neutral:s}});return x`
      <section class="xima-calendar-filter__section">
        <details
          .open=${this.filterState?.sections[e.identifier]??!0}
          @toggle=${l=>this.handleSectionToggle(e.identifier,l)}
        >
          <summary>
            <span class="xima-calendar-filter__section-toggle" aria-hidden="true"></span>
            <h3>${e.title}</h3>
          </summary>

          <xima-calendar-filter-tree
            .identifier=${e.identifier}
            .treeTitle=${e.title}
            .actionLabels=${this.filterLabels}
            .items=${n}
            .activeItems=${t.activeItems}
            .expandedItems=${t.expandedItems}
            @tree-state-change=${this.handleTreeStateChange}
          ></xima-calendar-filter-tree>
        </details>
      </section>
    `}renderFilter(e){return e.type==="tree"?this.renderTreeFilter(e):this.renderCheckboxListFilter(e)}handleTreeStateChange(e){this.filterState!==null&&this.updateFilterState(t=>H(t,e.detail))}renderCheckboxListFilter(e){if(e.items.length===0)return D;let t=this.filterState?.checkboxLists[e.identifier]??[];return x`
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
    `}async loadFilterConfiguration(){let e=window.top,t=e.TYPO3?.settings?.ajaxUrls?.xima_calendar_filter_options??e.TYPO3?.settings?.ximaCalendar?.filterOptionsUrl;if(!t){console.error("Calendar filter URL is not available"),this.filterLoadError=!0,this.requestUpdate();return}try{let a=await j(t);if(!q(a))throw new Error("Filter configuration could not be loaded");this.filterConfiguration=a.filters,this.filterColors=a.filterColors,this.firstDay=a.firstDay,this.locale=a.locale,this.appointmentSearchUrl=a.appointmentSearchUrl,this.colorSource=a.colorSource,this.filterState=a.state,this.filterLabels=a.labels,this.publishFilterConfiguration(),this.publishFilterState()}catch(a){console.error("Calendar filter configuration could not be loaded",a),this.filterLoadError=!0}this.requestUpdate()}handleCheckboxListChange(e){this.filterState!==null&&this.updateFilterState(t=>B(t,e.detail))}handleSectionToggle(e,t){let a=t.currentTarget;!(a instanceof HTMLDetailsElement)||this.filterState===null||this.updateFilterState(n=>({...n,sections:{...n.sections,[e]:a.open}}))}publishFilterConfiguration(){if(this.filterConfiguration===null)return;let e=window.top;e.ximaCalendarFilterConfiguration=this.filterConfiguration,e.dispatchEvent(new CustomEvent("xima-calendar-filter-configuration-loaded",{bubbles:!0,composed:!0,detail:this.filterConfiguration}))}publishFilterState(){if(this.filterState===null)return;let e=K(this.filterState),t=window.top;t.ximaCalendarFilterState=e,t.dispatchEvent(new CustomEvent("xima-calendar-filter-changed",{bubbles:!0,composed:!0,detail:e}))}dispatchFilterChange(){this.publishFilterState(),this.requestUpdate(),this.filterState!==null&&this.filterStatePersistence?.save(this.filterState)}updateFilterState(e){this.filterState!==null&&(this.filterState=e(this.filterState),this.dispatchFilterChange())}};customElements.define(se,L);export{L as CalendarFilterElement,se as navigationComponentName};
