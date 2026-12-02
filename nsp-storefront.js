/* NSP account, consultation and private administration UI */
(function () {
  "use strict";
  var cfg = window.NSP_SUPABASE_CONFIG || {};
  if (!cfg.url || !cfg.publishableKey || !window.supabase || !window.supabase.createClient) return;
  var db = window.NSP_STORE_CLIENT = window.supabase.createClient(cfg.url, cfg.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  var api = cfg.url.replace(/\/$/, "") + "/functions/v1/admin-api";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var money = function (v) { return v == null ? "Не указана" : Number(v).toLocaleString("ru-RU") + " сом"; };
  var when = function (v) { return v ? new Date(v).toLocaleString("ru-RU") : "—"; };
  var labels = {new:"Новый",confirmed:"Подтверждён",preparing:"Собирается",ready:"Готов",completed:"Завершён",cancelled:"Отменён",unpaid:"Не оплачен",pending:"Ожидает оплаты",paid:"Оплачен",refunded:"Возврат",failed:"Ошибка оплаты"};
  var sessionNow = null, adminData = {orders:[],products:[],consultations:[],partnerLeads:[],news:[]}, busy = false;

  var css = document.createElement("style");
  css.id = "nsp-storefront-v1";
  css.textContent = [
    ".nsp-account-trigger{border:1px solid #dce5e5;background:#fff;color:#173e52;border-radius:9px;padding:10px 13px;font:700 12px inherit;cursor:pointer;white-space:nowrap}",
    ".nsp-ext-page{max-width:1120px;margin:0 auto;padding:44px 20px 78px;color:#17364b}",
    ".nsp-ext-kicker{font-size:11px;letter-spacing:.15em;font-weight:800;color:#138f8d}",
    ".nsp-ext-page h1{font-size:clamp(30px,5vw,48px);line-height:1.08;margin:10px 0 12px;color:#12364b}",
    ".nsp-ext-lead{font-size:14px;line-height:1.7;color:#647787;max-width:720px}",
    ".nsp-ext-card{background:#fff;border:1px solid #e3eaeb;border-radius:16px;padding:clamp(18px,3vw,28px);box-shadow:0 8px 28px rgba(19,52,69,.055);margin:18px 0}",
    ".nsp-ext-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}",
    ".nsp-ext-form{display:grid;gap:13px}.nsp-ext-form label,.nsp-ext-product-form label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#455d6a}",
    ".nsp-ext-form input,.nsp-ext-form select,.nsp-ext-form textarea,.nsp-ext-product-form input,.nsp-ext-product-form select,.nsp-ext-product-form textarea{width:100%;min-width:0;padding:12px 14px;border:1px solid #d9e2e4;border-radius:9px;background:#fbfdfd;color:#17364b;font:inherit;font-size:14px}",
    ".nsp-ext-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}",
    ".nsp-ext-btn{border:1px solid #0e5969;background:#0e5969;color:#fff;padding:12px 17px;border-radius:9px;font-weight:800;font-size:13px;cursor:pointer}",
    ".nsp-ext-btn.secondary{background:#fff;color:#0e5969;border-color:#c9d9dc}.nsp-ext-btn:disabled{opacity:.55}",
    ".nsp-ext-link{border:0;background:none;color:#147b80;font-weight:800;font-size:13px;padding:8px 0;cursor:pointer}",
    ".nsp-ext-note{font-size:12px;line-height:1.65;color:#71808a}",
    ".nsp-ext-alert{border-radius:10px;padding:12px 14px;background:#eff7f5;color:#215a55;font-size:13px;line-height:1.5;margin:12px 0}.nsp-ext-alert.error{background:#fff1f0;color:#9a302b}",
    ".nsp-ext-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}.nsp-ext-tabs button{border:1px solid #d5e0e2;background:#fff;border-radius:999px;padding:9px 13px;color:#48616c;font-size:12px;font-weight:800}.nsp-ext-tabs button.active{background:#0e5969;color:#fff}",
    ".nsp-ext-table-wrap{overflow:auto}.nsp-ext-table{border-collapse:collapse;width:100%;min-width:650px;font-size:12px}.nsp-ext-table th,.nsp-ext-table td{padding:10px;border-bottom:1px solid #e8edef;text-align:left;vertical-align:top}.nsp-ext-table th{font-size:10px;color:#73828d;text-transform:uppercase}",
    ".nsp-ext-table select{max-width:150px;padding:8px;border:1px solid #dbe3e5;border-radius:7px;background:#fff}",
    ".nsp-ext-product-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.nsp-ext-product-form .wide{grid-column:1/-1}.nsp-ext-empty{padding:24px;text-align:center;color:#73828d;font-size:13px}",
    "@media(max-width:650px){.nsp-ext-grid,.nsp-ext-product-form{grid-template-columns:1fr}.nsp-ext-product-form .wide{grid-column:1}.nsp-ext-page{padding:28px 14px 55px}.nsp-account-trigger{padding:9px 10px;font-size:11px}}"
  ].join("");
  document.head.appendChild(css);

  function showNotice(el, message, error) {
    if (!el) return;
    el.className = "nsp-ext-alert" + (error ? " error" : "");
    el.textContent = message;
    el.hidden = false;
  }
  async function getSession() {
    var result = await db.auth.getSession();
    if (result.error) throw result.error;
    sessionNow = result.data.session;
    return sessionNow;
  }
  async function saveProfile(name, phone) {
    if (!sessionNow || !sessionNow.user) return;
    var result = await db.from("profiles").upsert({
      user_id: sessionNow.user.id,
      full_name: String(name || "").trim(),
      phone: String(phone || "").trim() || null
    }, {onConflict:"user_id"});
    if (result.error) throw result.error;
  }

  function installNav() {
    var actions = $(".header-actions");
    if (actions && !$("#nspAccountButton")) {
      var b = document.createElement("button");
      b.id = "nspAccountButton"; b.className = "nsp-account-trigger"; b.type = "button";
      b.textContent = "Войти"; b.onclick = function () { location.hash = "#account"; };
      actions.insertBefore(b, actions.firstChild);
    }
    var nav = $("#mainNav");
    if (nav && !$("#nspConsultLink")) {
      var a = document.createElement("a"); a.id = "nspConsultLink";
      a.href = "#consultation"; a.textContent = "Консультация"; nav.appendChild(a);
    }
  }

  function authMarkup() {
    return '<div class="nsp-ext-card"><div class="nsp-ext-tabs"><button type="button" class="active" data-auth-tab="login">Войти</button><button type="button" data-auth-tab="signup">Создать аккаунт</button></div>' +
      '<div id="nspAuthNotice" class="nsp-ext-alert" hidden></div><form id="nspAuthForm" class="nsp-ext-form">' +
      '<div id="nspSignupFields" class="nsp-ext-grid" hidden><label>Имя и фамилия<input name="fullName" autocomplete="name" maxlength="120"></label><label>Телефон<input name="phone" type="tel" autocomplete="tel" placeholder="+996 ..."></label></div>' +
      '<label>E-mail<input name="email" type="email" required autocomplete="email" placeholder="name@example.com"></label>' +
      '<label>Пароль<input name="password" type="password" required minlength="8" autocomplete="current-password" placeholder="Минимум 8 символов"></label>' +
      '<button class="nsp-ext-btn" id="nspAuthSubmit" type="submit">Войти</button></form>' +
      '<p class="nsp-ext-note">Регистрация может потребовать подтверждения e-mail. Не используйте пароль от NSP25.</p><button type="button" class="nsp-ext-link" id="nspResetPassword">Забыли пароль?</button></div>';
  }
  function authFrame() {
    $("#pageRoot").innerHTML = '<section class="nsp-ext-page"><header><div class="nsp-ext-kicker">ЛИЧНЫЙ КАБИНЕТ ПОКУПАТЕЛЯ</div><h1>Ваш аккаунт</h1><p class="nsp-ext-lead">Создайте аккаунт, чтобы видеть историю заказов и сохранять контактные данные.</p></header><div id="nspAccountContent"><div class="nsp-ext-card">Проверяем сессию…</div></div></section>';
  }
  function wireAuth() {
    var mode = "login", form = $("#nspAuthForm"), signup = $("#nspSignupFields");
    var note = $("#nspAuthNotice"), submit = $("#nspAuthSubmit"), tabs = $$("[data-auth-tab]");
    function setMode(next) {
      mode = next;
      tabs.forEach(function (t) { t.classList.toggle("active", t.dataset.authTab === mode); });
      signup.hidden = mode !== "signup";
      submit.textContent = mode === "signup" ? "Создать аккаунт" : "Войти";
      form.querySelector('[name="password"]').autocomplete = mode === "signup" ? "new-password" : "current-password";
      form.querySelector('[name="fullName"]').required = mode === "signup";
    }
    tabs.forEach(function (t) { t.onclick = function () { setMode(t.dataset.authTab); }; });
    setMode("login");
    form.onsubmit = async function (e) {
      e.preventDefault(); note.hidden = true; submit.disabled = true;
      var f = new FormData(form), email = String(f.get("email")).trim(), password = String(f.get("password"));
      try {
        if (mode === "signup") {
          var created = await db.auth.signUp({email:email,password:password,options:{data:{full_name:String(f.get("fullName")).trim(),phone:String(f.get("phone") || "").trim()}}});
          if (created.error) throw created.error;
          sessionNow = created.data.session;
          if (sessionNow) { await saveProfile(f.get("fullName"), f.get("phone")); showNotice(note, "Аккаунт создан. Вы вошли в личный кабинет."); await renderAccount(); }
          else showNotice(note, "Аккаунт создан. Подтвердите e-mail по ссылке из письма, затем войдите сюда.");
        } else {
          var login = await db.auth.signInWithPassword({email:email,password:password});
          if (login.error) throw login.error;
          sessionNow = login.data.session;
          await renderAccount();
        }
      } catch (err) { showNotice(note, err.message || "Не удалось выполнить запрос.", true); }
      finally { submit.disabled = false; }
    };
    $("#nspResetPassword").onclick = async function () {
      var email = String(form.querySelector('[name="email"]').value || "").trim();
      if (!email) { showNotice(note, "Сначала введите e-mail."); return; }
      try {
        var reset = await db.auth.resetPasswordForEmail(email, {redirectTo:location.origin + location.pathname + "#account"});
        if (reset.error) throw reset.error;
        showNotice(note, "Ссылка для смены пароля отправлена на e-mail.");
      } catch (err) { showNotice(note, err.message || "Не удалось отправить письмо.", true); }
    };
  }

  async function renderAccount() {
    authFrame();
    var box = $("#nspAccountContent");
    try {
      var s = await getSession();
      if (!s) { box.innerHTML = authMarkup(); wireAuth(); return; }
      var results = await Promise.all([
        db.from("profiles").select("full_name,phone").eq("user_id", s.user.id).maybeSingle(),
        db.from("orders").select("id,order_number,status,subtotal,payment_status,created_at,order_items(name_snapshot,quantity)").eq("customer_id", s.user.id).order("created_at", {ascending:false}).limit(50)
      ]);
      if (results[0].error) throw results[0].error;
      if (results[1].error) throw results[1].error;
      var profile = results[0].data || {full_name:s.user.user_metadata.full_name || "",phone:s.user.user_metadata.phone || ""};
      var orders = results[1].data || [];
      box.innerHTML = '<div class="nsp-ext-card"><div class="nsp-ext-kicker">ВЫ ВОШЛИ КАК</div><h2>' + esc(s.user.email) + '</h2><form id="nspProfileForm" class="nsp-ext-form"><div class="nsp-ext-grid">' +
        '<label>Имя и фамилия<input name="fullName" required maxlength="120" value="' + esc(profile.full_name) + '"></label><label>Телефон<input name="phone" type="tel" value="' + esc(profile.phone) + '" placeholder="+996 ..."></label></div>' +
        '<div class="nsp-ext-actions"><button class="nsp-ext-btn" type="submit">Сохранить данные</button><button class="nsp-ext-btn secondary" type="button" id="nspSignOut">Выйти</button><span id="nspProfileNotice" class="nsp-ext-note"></span></div></form></div>' +
        '<div class="nsp-ext-card"><h2>История заказов (' + orders.length + ')</h2>' +
        (orders.length ? '<div class="nsp-ext-table-wrap"><table class="nsp-ext-table"><thead><tr><th>Заказ</th><th>Дата</th><th>Состав</th><th>Сумма</th><th>Статус</th><th>Оплата</th></tr></thead><tbody>' +
          orders.map(function (o) { return '<tr><td>#' + esc(o.order_number) + '</td><td>' + when(o.created_at) + '</td><td>' + (o.order_items || []).map(function (i) { return esc(i.name_snapshot) + ' × ' + i.quantity; }).join("<br>") + '</td><td>' + money(o.subtotal) + '</td><td>' + esc(labels[o.status] || o.status) + '</td><td>' + esc(labels[o.payment_status] || o.payment_status) + '</td></tr>'; }).join("") +
          '</tbody></table></div>' : '<div class="nsp-ext-empty">Пока нет заказов. Выберите товары в каталоге.</div>') +
        '<p class="nsp-ext-note">Гостевые заказы, оформленные без входа, не отображаются в истории аккаунта.</p></div>';
      $("#nspSignOut").onclick = async function () { var out = await db.auth.signOut(); if (out.error) alert(out.error.message); else renderAccount(); };
      $("#nspProfileForm").onsubmit = async function (e) {
        e.preventDefault(); var f = new FormData(e.currentTarget), target = $("#nspProfileNotice");
        try { await saveProfile(f.get("fullName"), f.get("phone")); target.textContent = "Данные сохранены."; }
        catch (err) { target.textContent = err.message || "Не удалось сохранить."; }
      };
    } catch (err) { box.innerHTML = '<div class="nsp-ext-card"><div class="nsp-ext-alert error">' + esc(err.message || "Не удалось загрузить кабинет.") + '</div></div>'; }
  }

  function renderConsultation() {
    $("#pageRoot").innerHTML = '<section class="nsp-ext-page"><header><div class="nsp-ext-kicker">ПЕРСОНАЛЬНАЯ КОНСУЛЬТАЦИЯ</div><h1>Записаться на консультацию</h1><p class="nsp-ext-lead">Оставьте контакты и удобное время. Представитель свяжется с вами для согласования консультации.</p></header>' +
      '<div class="nsp-ext-card"><div id="nspConsultNotice" class="nsp-ext-alert" hidden></div><form id="nspConsultForm" class="nsp-ext-form">' +
      '<div class="nsp-ext-grid"><label>Имя и фамилия<input name="customer_name" required minlength="2" maxlength="120"></label><label>Телефон<input name="phone" required minlength="7" maxlength="24" type="tel" placeholder="+996 ..."></label>' +
      '<label>Желаемая дата<input name="preferred_date" type="date"></label><label>Удобное время<select name="preferred_time"><option value="">Не принципиально</option><option>Утро, 09:00–12:00</option><option>День, 12:00–15:00</option><option>Вечер, 15:00–19:00</option></select></label></div>' +
      '<label>Тема консультации<select name="topic"><option value="">Выберите тему</option><option>Вопрос по продукции</option><option>Как оформить заказ</option><option>Партнёрство</option><option>Другое</option></select></label>' +
      '<label>Комментарий<textarea name="message" rows="4" maxlength="1500"></textarea></label><input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">' +
      '<div class="nsp-ext-actions"><button class="nsp-ext-btn" type="submit">Отправить заявку</button><span class="nsp-ext-note">Не отправляйте через форму медицинские документы или чувствительные данные.</span></div></form></div></section>';
    $("#nspConsultForm").onsubmit = async function (e) {
      e.preventDefault(); var form = e.currentTarget, btn = form.querySelector('[type="submit"]'), note = $("#nspConsultNotice"), f = new FormData(form);
      btn.disabled = true; btn.textContent = "Отправляем…"; note.hidden = true;
      try {
        var result = await db.functions.invoke("submit-consultation", {body:{
          customer_name:String(f.get("customer_name")).trim(), phone:String(f.get("phone")).trim(),
          preferred_date:String(f.get("preferred_date") || "") || null, preferred_time:String(f.get("preferred_time") || "") || null,
          topic:String(f.get("topic") || "").trim(), message:String(f.get("message") || "").trim(), website:String(f.get("website") || "")
        }});
        if (result.error) throw result.error;
        if (!result.data || !result.data.id) throw new Error("Сервер не подтвердил заявку.");
        form.reset(); showNotice(note, "Заявка принята. Мы свяжемся с вами по указанному телефону.");
      } catch (err) { showNotice(note, err.message || "Не удалось отправить заявку.", true); }
      finally { btn.disabled = false; btn.textContent = "Отправить заявку"; }
    };
  }

  async function renderNewsPage(category) {
    var isPartner = category === "partner-news";
    var title = isPartner ? "Новости партнёров" : "Новости компании";
    $("#pageRoot").innerHTML = '<section class="nsp-ext-page"><header><div class="nsp-ext-kicker">ИНФОРМАЦИОННЫЙ РАЗДЕЛ</div><h1>' + title + '</h1><p class="nsp-ext-lead">' + (isPartner ? "События, публикации и объявления партнёрского сообщества." : "Новости и обновления компании.") + '</p><p class="nsp-ext-note"><a href="#company/' + (isPartner ? "news" : "partner-news") + '">' + (isPartner ? "Новости компании" : "Новости партнёров") + ' →</a></p></header><div id="nspNewsList"><div class="nsp-ext-card">Загружаем публикации…</div></div></section>';
document.title=title+" — независимый партнёр NSP";
    try {
      var result = await db.from("news_posts").select("id,title,excerpt,body,image_url,author,published_at,created_at").eq("category",category).eq("is_published",true).order("published_at",{ascending:false}).limit(50);
      if (result.error) throw result.error;
      var items = result.data || [], box = $("#nspNewsList");
      if (!items.length) { box.innerHTML = '<div class="nsp-ext-card nsp-ext-empty">Публикаций пока нет. Материалы появятся здесь после их добавления администратором.</div>'; return; }
      box.innerHTML = items.map(function(p){return '<article class="nsp-news-card">' + (p.image_url ? '<img class="nsp-news-image" src="' + esc(p.image_url) + '" alt="' + esc(p.title) + '" loading="lazy">' : '') + '<div class="nsp-news-meta">' + when(p.published_at || p.created_at) + (p.author ? ' · ' + esc(p.author) : '') + '</div><h2>' + esc(p.title) + '</h2>' + (p.excerpt ? '<p class="nsp-ext-lead">' + esc(p.excerpt) + '</p>' : '') + '<div class="nsp-news-body">' + esc(p.body) + '</div></article>';}).join("");
    } catch(err) { var box=$("#nspNewsList"); if(box) box.innerHTML='<div class="nsp-ext-card nsp-ext-alert error">' + esc(err.message || "Не удалось загрузить публикации.") + '</div>'; }
  }

  async function partnerLeadSubmit(e) {
    var form=e.target;
    e.preventDefault(); e.stopImmediatePropagation();
    var f = new FormData(form), btn = form.querySelector('[type="submit"]');
    var note = form.querySelector("[data-partner-notice]");
    if (!note) { note=document.createElement("div"); note.setAttribute("data-partner-notice",""); note.className="fine-print"; form.appendChild(note); }
    var payload = {sponsorId:"7742321",fullName:String(f.get("fullName")||"").trim(),region:String(f.get("region")||"").trim(),locality:String(f.get("locality")||"").trim(),serviceCenter:String(f.get("serviceCenter")||"").trim(),mobile:String(f.get("mobile")||"").trim(),address:String(f.get("address")||"").trim(),email:String(f.get("email")||"").trim(),wasPartner:f.get("wasPartner")==="on",mailing:f.get("mailing")==="on",terms:f.get("terms")==="on",privacyConsent:f.get("privacyConsent")==="on",website:""};
    btn.disabled=true; btn.textContent="Отправляем заявку…"; note.textContent="";
    try {
      var result=await db.functions.invoke("submit-partner-lead",{body:payload});
      if(result.error) throw result.error;
      if(!result.data || !result.data.id) throw new Error("Сервер не подтвердил получение заявки.");
      form.reset(); note.textContent="Заявка принята и сохранена. Куратор свяжется с вами по указанному телефону.";
    } catch(err) { note.textContent=err.message || "Не удалось отправить заявку. Попробуйте позже."; note.style.color="#a83232"; }
    finally { btn.disabled=false; btn.textContent="Отправить заявку"; }
  }
  document.addEventListener("submit",function(e){if(e.target && e.target.id==="partnerLeadForm") partnerLeadSubmit(e);},true);

  async function syncAdminLink(s) {
    var nav = $("#mainNav"), old = $("#nspAdminLink");
    if (old) old.remove();
    if (!s || !nav) return;
    try {
      await adminRequest("orders");
      var link = document.createElement("a");
      link.id = "nspAdminLink";
      link.href = "#admin";
      link.textContent = "Панель управления";
      nav.appendChild(link);
    } catch (ignore) {}
  }

  async function adminRequest(path, options) {
    options = options || {}; var s = sessionNow || await getSession();
    if (!s) throw new Error("Сначала войдите в аккаунт.");
    var res = await fetch(api + "/" + path, {method:options.method || "GET",headers:{apikey:cfg.publishableKey,Authorization:"Bearer " + s.access_token,"Content-Type":"application/json"},body:options.body ? JSON.stringify(options.body) : undefined});
    var json = {}; try { json = await res.json(); } catch (ignore) {}
    if (!res.ok) throw new Error(json.error || "Ошибка сервера (" + res.status + ")");
    return json.data;
  }
  function adminPanel(tab) {
    var data = adminData;
    var head = '<div class="nsp-ext-tabs"><button data-admin-tab="orders" class="' + (tab === "orders" ? "active" : "") + '">Заказы (' + data.orders.length + ')</button><button data-admin-tab="products" class="' + (tab === "products" ? "active" : "") + '">Товары (' + data.products.length + ')</button><button data-admin-tab="consultations" class="' + (tab === "consultations" ? "active" : "") + '">Консультации (' + data.consultations.length + ')</button><button data-admin-tab="partner-leads" class="' + (tab === "partner-leads" ? "active" : "") + '">Партнёры (' + data.partnerLeads.length + ')</button><button data-admin-tab="news" class="' + (tab === "news" ? "active" : "") + '">Новости (' + data.news.length + ')</button></div>';
    var body = "";
    if (tab === "orders") body = '<div class="nsp-ext-card"><h2>Заказы</h2><button class="nsp-ext-link" data-admin-refresh>Обновить</button>' +
      (data.orders.length ? '<div class="nsp-ext-table-wrap"><table class="nsp-ext-table"><thead><tr><th>Заказ / дата</th><th>Покупатель</th><th>Состав</th><th>Сумма</th><th>Статус</th><th>Оплата</th><th></th></tr></thead><tbody>' +
      data.orders.map(function (o) { return '<tr><td>#' + esc(o.order_number) + '<br>' + when(o.created_at) + '</td><td>' + esc(o.customer_name) + '<br>' + esc(o.phone) + '<br>' + esc(o.delivery_address) + '</td><td>' + (o.order_items || []).map(function (i) { return esc(i.name_snapshot) + ' × ' + i.quantity; }).join("<br>") + '</td><td>' + money(o.subtotal) + '</td><td><select data-order-status="' + esc(o.id) + '">' + ["new","confirmed","preparing","ready","completed","cancelled"].map(function (v) { return '<option value="' + v + '"' + (o.status === v ? " selected" : "") + '>' + labels[v] + '</option>'; }).join("") + '</select></td><td>' + esc(labels[o.payment_status] || o.payment_status) + '</td><td><button class="nsp-ext-btn secondary" data-save-order="' + esc(o.id) + '">Сохранить</button></td></tr>'; }).join("") +
      '</tbody></table></div>' : '<div class="nsp-ext-empty">Пока нет заказов.</div>') + '</div>';
    else if (tab === "consultations") body = '<div class="nsp-ext-card"><h2>Заявки на консультацию</h2><button class="nsp-ext-link" data-admin-refresh>Обновить</button>' +
      (data.consultations.length ? '<div class="nsp-ext-table-wrap"><table class="nsp-ext-table"><thead><tr><th>Дата</th><th>Клиент</th><th>Тема и сообщение</th><th>Статус</th><th></th></tr></thead><tbody>' +
      data.consultations.map(function (o) { return '<tr><td>' + when(o.created_at) + '<br>' + esc(o.preferred_date || "") + '</td><td>' + esc(o.customer_name) + '<br>' + esc(o.phone) + '</td><td>' + esc(o.topic || "—") + '<br>' + esc(o.message || "") + '</td><td><select data-consult-status="' + esc(o.id) + '">' + ["new","contacted","scheduled","completed","cancelled"].map(function (v) { return '<option value="' + v + '"' + (o.status === v ? " selected" : "") + '>' + labels[v] + '</option>'; }).join("") + '</select></td><td><button class="nsp-ext-btn secondary" data-save-consult="' + esc(o.id) + '">Сохранить</button></td></tr>'; }).join("") +
      '</tbody></table></div>' : '<div class="nsp-ext-empty">Пока нет заявок.</div>') + '</div>';
    else if (tab === "partner-leads") body = '<div class="nsp-ext-card"><h2>Заявки на регистрацию партнёров</h2><button class="nsp-ext-link" data-admin-refresh>Обновить</button>' +
      (data.partnerLeads.length ? '<div class="nsp-ext-table-wrap"><table class="nsp-ext-table"><thead><tr><th>Дата</th><th>ФИО / контакты</th><th>Регион / адрес</th><th>Данные</th><th>Статус</th><th></th></tr></thead><tbody>' +
      data.partnerLeads.map(function(p){return '<tr><td>'+when(p.created_at)+'</td><td>'+esc(p.full_name)+'<br>'+esc(p.mobile)+'<br>'+esc(p.email)+'</td><td>'+esc(p.region)+', '+esc(p.locality)+'<br>'+esc(p.address)+'</td><td>Спонсор: '+esc(p.sponsor_id)+'<br>СЦ: '+esc(p.service_center)+'<br>Ранее партнёр: '+(p.was_partner?'Да':'Нет')+'<br>Рассылка: '+(p.mailing_consent?'Да':'Нет')+'</td><td><select data-partner-status="'+esc(p.id)+'">'+[['new','Новая'],['contacted','Связались'],['submitted_to_nsp','Передана в NSP25'],['completed','Завершена'],['rejected','Отклонена']].map(function(v){return '<option value="'+v[0]+'"'+(p.status===v[0]?' selected':'')+'>'+v[1]+'</option>';}).join('')+'</select></td><td><button class="nsp-ext-btn secondary" data-save-partner="'+esc(p.id)+'">Сохранить</button></td></tr>';}).join('')+'</tbody></table></div>' : '<div class="nsp-ext-empty">Заявок пока нет.</div>')+'</div>';
    else if (tab === "news") body = '<div class="nsp-ext-card"><div class="nsp-ext-actions"><h2>Публикации</h2><button class="nsp-ext-btn" data-new-news>Добавить публикацию</button></div><button class="nsp-ext-link" data-admin-refresh>Обновить</button>' +
      (data.news.length ? '<div class="nsp-ext-table-wrap"><table class="nsp-ext-table"><thead><tr><th>Раздел</th><th>Заголовок</th><th>Дата</th><th>Статус</th><th></th></tr></thead><tbody>'+data.news.map(function(p){return '<tr><td>'+(p.category==='news'?'Новости компании':'Новости партнёров')+'</td><td>'+esc(p.title)+'</td><td>'+when(p.created_at)+'</td><td>'+(p.is_published?'Опубликовано':'Черновик')+'</td><td><button class="nsp-ext-btn secondary" data-edit-news="'+esc(p.id)+'">Изменить</button></td></tr>';}).join('')+'</tbody></table></div>' : '<div class="nsp-ext-empty">Публикаций пока нет.</div>')+'<div id="nspNewsEditor"></div></div>';
    else body = '<div class="nsp-ext-card"><div class="nsp-ext-actions"><h2>Каталог товаров</h2><button class="nsp-ext-btn" data-new-product>Добавить товар</button></div><div class="nsp-ext-table-wrap"><table class="nsp-ext-table"><thead><tr><th>Артикул</th><th>Название</th><th>Категория</th><th>Цена</th><th>Статус</th><th></th></tr></thead><tbody>' +
      data.products.map(function (p) { return '<tr><td>' + esc(p.sku || "—") + '</td><td>' + esc(p.name) + '</td><td>' + esc(p.category) + '</td><td>' + money(p.sale_price) + '</td><td>' + (p.is_active ? "Активен" : "Скрыт") + '</td><td><button class="nsp-ext-btn secondary" data-edit-product="' + esc(p.id) + '">Изменить</button></td></tr>'; }).join("") +
      '</tbody></table></div><div id="nspProductEditor"></div></div>';
    return head + '<div id="nspAdminPanel">' + body + '</div>';
  }
  async function reloadAdmin(tab) {
    if (busy) return; busy = true;
    try {
      var results = await Promise.all([adminRequest("orders"),adminRequest("products"),adminRequest("consultations"),adminRequest("partner-leads"),adminRequest("news")]);
      adminData = {orders:results[0] || [], products:results[1] || [], consultations:results[2] || [], partnerLeads:results[3] || [], news:results[4] || []};
      var box = $("#nspAdminContent"); if (box) box.innerHTML = adminPanel(tab || "orders");
    } finally { busy = false; }
  }
  async function renderAdmin() {
    $("#pageRoot").innerHTML = '<section class="nsp-ext-page"><header><div class="nsp-ext-kicker">ЗАКРЫТАЯ ПАНЕЛЬ УПРАВЛЕНИЯ</div><h1>Управление магазином</h1><p class="nsp-ext-lead">Доступ предоставляется только аккаунтам из серверного списка администраторов.</p></header><div id="nspAdminMessage" class="nsp-ext-alert">Проверяем права доступа…</div><div id="nspAdminContent"></div></section>';
    var m = $("#nspAdminMessage"), box = $("#nspAdminContent");
    try {
      var s = await getSession();
      if (!s) { showNotice(m,"Войдите под аккаунтом клиента-администратора. Доступ закрыт.",true); box.innerHTML = '<div class="nsp-ext-card"><a class="nsp-ext-btn" href="#account">Перейти ко входу</a></div>'; return; }
      await reloadAdmin("orders"); m.textContent = "Доступ подтверждён сервером. Панель доступна только администратору.";
    } catch (err) {
      showNotice(m,err.message || "Нет доступа к панели.",true);
      box.innerHTML = '<div class="nsp-ext-card"><p class="nsp-ext-note">Если это аккаунт владельца магазина, его user ID нужно добавить в таблицу admin_users в Supabase. Обычные покупатели доступ не получат.</p><a class="nsp-ext-btn secondary" href="#account">Личный кабинет</a></div>';
    }
  }
  function productEditor(p) {
    p = p || {}; var editing = Boolean(p.id), target = $("#nspProductEditor");
    target.innerHTML = '<div class="nsp-ext-card"><h2>' + (editing ? "Изменить товар" : "Новый товар") + '</h2><form id="nspProductForm" class="nsp-ext-product-form">' +
      '<input type="hidden" name="id" value="' + esc(p.id || "") + '">' +
      '<label>Артикул<input name="sku" value="' + esc(p.sku || "") + '"></label><label>Название *<input name="name" required minlength="2" maxlength="180" value="' + esc(p.name || "") + '"></label>' +
      '<label>Категория<select name="category">' + ["БАД","Для дома и семьи","Программы","Bremani Care"].map(function (v) { return '<option' + (p.category === v ? " selected" : "") + '>' + v + '</option>'; }).join("") + '</select></label>' +
      '<label>Объём / упаковка<input name="volume" value="' + esc(p.volume || "") + '"></label><label>Розничная цена<input name="retail_price" type="number" min="0" step=".01" value="' + esc(p.retail_price == null ? "" : p.retail_price) + '"></label>' +
      '<label>Цена продажи<input name="sale_price" type="number" min="0" step=".01" value="' + esc(p.sale_price == null ? "" : p.sale_price) + '"></label><label>PV<input name="pv" type="number" min="0" step=".01" value="' + esc(p.pv == null ? "" : p.pv) + '"></label><label>URL фото<input name="image_url" type="url" value="' + esc(p.image_url || "") + '"></label>' +
      '<label class="wide">Описание<textarea name="description" rows="3">' + esc(p.description || "") + '</textarea></label><label class="wide">Примечание о цене<input name="price_note" value="' + esc(p.price_note || "") + '"></label>' +
      '<label>Сортировка<input name="sort_order" type="number" value="' + esc(p.sort_order == null ? 0 : p.sort_order) + '"></label><label>Статус<select name="is_active"><option value="true"' + (p.is_active === false ? "" : " selected") + '>Активен</option><option value="false"' + (p.is_active === false ? " selected" : "") + '>Скрыт</option></select></label>' +
      '<div class="wide nsp-ext-actions"><button class="nsp-ext-btn" type="submit">' + (editing ? "Сохранить" : "Создать товар") + '</button><button class="nsp-ext-btn secondary" type="button" data-cancel-product>Закрыть</button><span id="nspProductNotice" class="nsp-ext-note"></span></div></form></div>';
    $("#nspProductForm").onsubmit = async function (e) {
      e.preventDefault(); var form = e.currentTarget, btn = form.querySelector('[type="submit"]'), f = new FormData(form), payload = {};
      btn.disabled = true;
      ["sku","name","category","volume","image_url","description","price_note"].forEach(function (k) { payload[k] = String(f.get(k) || "").trim() || null; });
      ["retail_price","sale_price","pv","sort_order"].forEach(function (k) { var v = String(f.get(k) || "").trim(); payload[k] = v === "" ? null : Number(v); });
      payload.is_active = f.get("is_active") === "true";
      try {
        var id = String(f.get("id") || "");
        await adminRequest(id ? "products/" + encodeURIComponent(id) : "products", {method:id ? "PATCH" : "POST",body:payload});
        showNotice($("#nspProductNotice"),"Сохранено."); await reloadAdmin("products");
      } catch (err) { showNotice($("#nspProductNotice"),err.message || "Ошибка сохранения.",true); }
      finally { btn.disabled = false; }
    };
    $("[data-cancel-product]").onclick = function () { $("#nspProductEditor").innerHTML = ""; };
  }
  function newsEditor(p) {
    p=p||{}; var editing=Boolean(p.id), target=$("#nspNewsEditor");
    target.innerHTML='<div class="nsp-ext-card"><h2>'+(editing?'Изменить публикацию':'Новая публикация')+'</h2><form id="nspNewsForm" class="nsp-admin-form">'+
      '<label>Раздел<select name="category"><option value="news"'+(p.category==='news'?' selected':'')+'>Новости компании</option><option value="partner-news"'+(p.category==='partner-news'?' selected':'')+'>Новости партнёров</option></select></label>'+
      '<label>Заголовок<input name="title" required minlength="3" maxlength="180" value="'+esc(p.title||'')+'"></label>'+
      '<label>Краткий анонс<textarea name="excerpt" maxlength="500">'+esc(p.excerpt||'')+'</textarea></label>'+
      '<label>Полный текст<textarea name="body" required maxlength="20000">'+esc(p.body||'')+'</textarea></label>'+
      '<label>Ссылка на изображение (HTTPS)<input name="image_url" type="url" value="'+esc(p.image_url||'')+'"></label>'+
      '<label>Автор / источник<input name="author" maxlength="100" value="'+esc(p.author||'')+'"></label>'+
      '<label><input name="is_published" type="checkbox" style="width:auto" '+(p.is_published?'checked':'')+'> Опубликовать сразу</label>'+
      '<div class="nsp-ext-actions"><button class="nsp-ext-btn" type="submit">Сохранить</button><button class="nsp-ext-btn secondary" type="button" data-cancel-news>Закрыть</button><span id="nspNewsNotice" class="nsp-ext-note"></span></div></form></div>';
    $("#nspNewsForm").onsubmit=async function(e){e.preventDefault();var form=e.currentTarget,f=new FormData(form),btn=form.querySelector('[type="submit"]');btn.disabled=true;
      var payload={category:f.get("category"),title:String(f.get("title")||"").trim(),excerpt:String(f.get("excerpt")||"").trim(),body:String(f.get("body")||"").trim(),image_url:String(f.get("image_url")||"").trim(),author:String(f.get("author")||"").trim(),is_published:f.get("is_published")==="on"};
      try{await adminRequest(editing?"news/"+encodeURIComponent(p.id):"news",{method:editing?"PATCH":"POST",body:payload});showNotice($("#nspNewsNotice"),"Публикация сохранена.");await reloadAdmin("news");}
      catch(err){showNotice($("#nspNewsNotice"),err.message||"Не удалось сохранить.",true);}finally{btn.disabled=false;}
    };
    $("[data-cancel-news]").onclick=function(){$("#nspNewsEditor").innerHTML="";};
  }
  function bindAdminEvents() {
    document.addEventListener("click",async function (e) {
      var tab = e.target.closest("[data-admin-tab]");
      if (tab) { try { await reloadAdmin(tab.dataset.adminTab); } catch (err) { alert(err.message || "Не удалось открыть раздел."); } return; }
      if (e.target.closest("[data-admin-refresh]")) { try { await reloadAdmin(($("[data-admin-tab].active") || {}).dataset.adminTab || "orders"); } catch (err) { alert(err.message); } return; }
      var so = e.target.closest("[data-save-order]");
      if (so) {
        var id = so.dataset.saveOrder;
        var status = $('[data-order-status="' + CSS.escape(id) + '"]')?.value;
        so.disabled = true;
        try { await adminRequest("orders/" + encodeURIComponent(id),{method:"PATCH",body:{status:status}}); await reloadAdmin("orders"); }
        catch (err) { alert(err.message); so.disabled = false; } return;
      }
      var sc = e.target.closest("[data-save-consult]");
      if (sc) {
        var cid = sc.dataset.saveConsult, cstatus = $('[data-consult-status="' + CSS.escape(cid) + '"]')?.value;
        sc.disabled = true;
        try { await adminRequest("consultations/" + encodeURIComponent(cid),{method:"PATCH",body:{status:cstatus}}); await reloadAdmin("consultations"); }
        catch (err) { alert(err.message); sc.disabled = false; } return;
      }
      var sp = e.target.closest("[data-save-partner]");
      if (sp) { var pid=sp.dataset.savePartner, pstatus=$('[data-partner-status="'+CSS.escape(pid)+'"]')?.value; sp.disabled=true; try { await adminRequest("partner-leads/"+encodeURIComponent(pid),{method:"PATCH",body:{status:pstatus}}); await reloadAdmin("partner-leads"); } catch(err){alert(err.message);sp.disabled=false;} return; }
      if (e.target.closest("[data-new-news]")) { newsEditor(); return; }
      var en = e.target.closest("[data-edit-news]");
      if (en) { var np=adminData.news.find(function(x){return x.id===en.dataset.editNews;}); if(np) newsEditor(np); return; }
      if (e.target.closest("[data-new-product]")) { productEditor(); return; }
      var edit = e.target.closest("[data-edit-product]");
      if (edit) { var p = adminData.products.find(function (x) { return x.id === edit.dataset.editProduct; }); if (p) productEditor(p); }
    });
  }

  var originalRender = window.renderPage;
  if (typeof originalRender === "function") {
    window.renderPage = function () {
      var routeParts = (location.hash.replace(/^#/,"").split("/") || ["home"]);
      var route = routeParts[0] || "home", subRoute = routeParts[1] || "";
      if (route === "account") renderAccount();
      else if (route === "consultation") renderConsultation();
      else if (route === "admin") renderAdmin();
      else if (route === "news" || route === "partner-news") renderNewsPage(route);
      else if ((route === "company" || route === "resource") && (subRoute === "news" || subRoute === "partner-news")) renderNewsPage(subRoute);
      else originalRender();
    };
  }
  installNav();
  bindAdminEvents();
  db.auth.onAuthStateChange(function (_event, nextSession) {
    sessionNow = nextSession;
    var button = $("#nspAccountButton"); if (button) button.textContent = nextSession ? "Кабинет" : "Войти";
    if (location.hash === "#account") renderAccount();
    syncAdminLink(nextSession);
  });
  getSession().then(function (s) { var button = $("#nspAccountButton"); if (button) button.textContent = s ? "Кабинет" : "Войти"; return syncAdminLink(s); }).catch(function () {});
})();