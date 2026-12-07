(() => {
  'use strict';

  const translatedCodes = ['en', 'es', 'fr', 'ru', 'ar', 'eo'];
  const locales = [
    ['zh', 'zh-CN', '中文', '声势', '歌手研究'],
    ['en', 'en', 'English', 'Shengshi', 'Singer Research'],
    ['es', 'es', 'Español', 'Shengshi', 'Investigación de cantantes'],
    ['fr', 'fr', 'Français', 'Shengshi', 'Recherche sur les chanteurs'],
    ['ru', 'ru', 'Русский', 'Shengshi', 'Исследование певцов'],
    ['ar', 'ar', 'العربية', 'Shengshi', 'أبحاث المغنين'],
    ['eo', 'eo', 'Esperanto', 'Shengshi', 'Esploro pri kantistoj'],
  ].map(([code, lang, label, brand, subtitle]) => Object.freeze({
    code, lang, label, brand, subtitle, title: `${subtitle} · ${brand}`, path: `/${code}/see`, dir: code === 'ar' ? 'rtl' : 'ltr',
  }));
  const metadata = new Map(locales.map(item => [item.code, item]));
  const routeCode = (window.location.pathname.split('/')[1] || '').toLowerCase();
  const meta = metadata.get(routeCode) ?? metadata.get('en');
  const dictionary = new Map();
  const patterns = [];

  function asTranslations(row) {
    if (Array.isArray(row)) return Object.fromEntries(translatedCodes.map((code, index) => [code, row[index]]));
    return row && typeof row === 'object' ? row : { en: row };
  }

  function register(rows) {
    for (const [source, values] of Object.entries(rows ?? {})) {
      const key = source.trim();
      if (!key) continue;
      const known = dictionary.get(key) ?? {};
      const next = asTranslations(values);
      for (const code of translatedCodes) {
        if (!known[code] && typeof next[code] === 'string' && next[code].trim()) known[code] = next[code];
      }
      dictionary.set(key, known);
    }
  }

  function registerPatterns(rows) {
    for (const [pattern, values] of rows ?? []) {
      if (!(pattern instanceof RegExp) || !pattern.source.startsWith('^') || !pattern.source.endsWith('$') || pattern.global || pattern.sticky) continue;
      patterns.push([pattern, asTranslations(values)]);
    }
  }

  function t(source, locale = meta.code) {
    if (typeof source !== 'string' || locale === 'zh' || locale === 'zh-CN' || !source.trim()) return source;
    const key = source.trim();
    const values = dictionary.get(key);
    let translated = values?.[locale] ?? values?.en;
    if (!translated && key.length <= 650) {
      for (const [pattern, next] of patterns) {
        const replacement = next[locale] ?? next.en;
        if (typeof replacement !== 'string' || !pattern.test(key)) continue;
        translated = key.replace(pattern, replacement);
        break;
      }
    }
    return translated ? source.slice(0, source.indexOf(key)) + translated + source.slice(source.indexOf(key) + key.length) : source;
  }

  const excluded = [
    'script', 'style', 'noscript', 'template', 'code', 'pre', 'textarea', '[contenteditable]',
    '[data-i18n-keep]', '[translate="no"]', '.avatar', '.onepage-avatar', '.onepage-heading h1',
    '.artist-card h2', '.search-result strong', '.rank-track strong', '.rank-track small a',
    '.onepage-timeline .onepage-inline strong', '.onepage-list a', '.onepage-work-title', '.onepage-event-title',
  ].join(',');
  const localAttributes = ['aria-label', 'placeholder', 'title', 'alt', 'label'];

  function translate(root = document, locale = meta.code) {
    if (!root || locale === 'zh' || locale === 'zh-CN') return;
    const doc = root.ownerDocument ?? document;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest(excluded)) continue;
      const translated = node.parentElement?.matches('.artist-trend-figure figcaption')
        ? node.nodeValue.split(' · ').map(part => t(part, locale)).join(' · ')
        : t(node.nodeValue, locale);
      if (translated !== node.nodeValue) node.nodeValue = translated;
    }
    const selector = localAttributes.map(name => `[${name}]`).join(',');
    const elements = [...root.querySelectorAll(selector)];
    if (root.matches?.(selector)) elements.unshift(root);
    for (const element of elements) {
      if (element.closest(excluded)) continue;
      for (const name of localAttributes) {
        const value = element.getAttribute(name);
        const translated = t(value, locale);
        if (translated !== value) element.setAttribute(name, translated);
      }
    }
  }

  function registerLines(lines) {
    register(Object.fromEntries(lines.trim().split('\n').map(line => {
      const [source, ...values] = line.split('|');
      return [source, values];
    })));
  }

  document.documentElement.lang = meta.lang;
  document.documentElement.dir = meta.dir;
  window.SHENGSHI_I18N = Object.freeze({ locale: meta.code, lang: meta.lang, dir: meta.dir, meta,
    locales: Object.freeze(locales), t, translate, register, registerPatterns });

  registerLines(`
声势|Shengshi|Shengshi|Shengshi|Shengshi|Shengshi|Shengshi
歌手研究|Singer Research|Investigación de cantantes|Recherche sur les chanteurs|Исследование певцов|أبحاث المغنين|Esploro pri kantistoj
艺人研究|Artist Research|Investigación de artistas|Analyse des artistes|Исследование артистов|أبحاث الفنانين|Esploro pri artistoj
声势，歌手研究|Shengshi, Singer Research|Shengshi, investigación de cantantes|Shengshi, recherche sur les chanteurs|Shengshi, исследование певцов|Shengshi، أبحاث المغنين|Shengshi, esploro pri kantistoj
声势，艺人看板|Shengshi, artist dashboard|Shengshi, panel del artista|Shengshi, tableau de bord artiste|Shengshi, панель артиста|Shengshi، لوحة الفنان|Shengshi, artista panelo
音乐数据工作台|Music data workspace|Área de datos musicales|Espace de données musicales|Рабочая область музыкальных данных|مساحة عمل بيانات الموسيقى|Laborspaco pri muzikaj datumoj
跳到主要内容|Skip to main content|Ir al contenido principal|Passer au contenu principal|К основному содержанию|الانتقال إلى المحتوى الرئيسي|Iri al la ĉefa enhavo
主导航|Main navigation|Navegación principal|Navigation principale|Основная навигация|التنقل الرئيسي|Ĉefa navigado
工作台|Workspace|Área de trabajo|Espace de travail|Рабочая область|مساحة العمل|Laborspaco
艺人看板|Artist dashboard|Panel del artista|Tableau de bord artiste|Панель артиста|لوحة الفنان|Artista panelo
艺人库|Artist directory|Directorio de artistas|Répertoire des artistes|Каталог артистов|دليل الفنانين|Artistaro
歌手看板|Singer dashboard|Panel del cantante|Tableau de bord des chanteurs|Панель певца|لوحة بيانات المغنين|Kantista panelo
歌手库|Singer directory|Directorio de cantantes|Répertoire des chanteurs|Каталог певцов|دليل المغنين|Kantistaro
首页|Home|Inicio|Accueil|Главная|الرئيسية|Hejmo
歌手看板分区|Singer dashboard sections|Secciones del panel del cantante|Sections du tableau de bord des chanteurs|Разделы панели певца|أقسام لوحة بيانات المغنين|Sekcioj de la kantista panelo
正在载入歌手看板…|Loading singer dashboard…|Cargando el panel del cantante…|Chargement du tableau de bord des chanteurs…|Загрузка панели певца…|جارٍ تحميل لوحة بيانات المغنين…|Ŝargado de la kantista panelo…
多维榜单|Chart explorer|Explorador de listas|Explorateur de classements|Обзор чартов|مستكشف التصنيفات|Esplorilo de furorlistoj
节目与活动|Shows & events|Programas y eventos|Émissions et événements|Программы и события|البرامج والفعاليات|Programoj kaj eventoj
节目与商业动态|Shows & industry activity|Programas y actividad comercial|Émissions et actualité commerciale|Программы и деловая активность|البرامج والنشاط التجاري|Programoj kaj komerca agado
数据来源|Data sources|Fuentes de datos|Sources de données|Источники данных|مصادر البيانات|Datumfontoj
我的关注|Following|Artistas seguidos|Artistes suivis|Отслеживаемые|أتابع|Sekvataj artistoj
数据口径|Methodology|Metodología|Méthodologie|Методология|المنهجية|Metodiko
查看数据口径|View methodology|Ver metodología|Voir la méthodologie|Смотреть методологию|عرض المنهجية|Vidi la metodikon
全球歌手|Global singers|Cantantes de todo el mundo|Chanteurs du monde entier|Певцы со всего мира|مغنون من حول العالم|Kantistoj el la tuta mondo
全球艺人|Global artists|Artistas de todo el mundo|Artistes du monde entier|Артисты мира|فنانون من حول العالم|Artistoj el la tuta mondo
市场总览|Market overview|Panorama del mercado|Vue d’ensemble du marché|Обзор рынка|نظرة عامة على السوق|Merkata superrigardo
中国内地|Mainland China|China continental|Chine continentale|Материковый Китай|البر الرئيسي للصين|Kontinenta Ĉinio
中国内地市场|Mainland China market|Mercado de China continental|Marché de Chine continentale|Рынок материкового Китая|سوق البر الرئيسي للصين|Merkato de kontinenta Ĉinio
中国内地榜单|Mainland China charts|Listas de China continental|Classements de Chine continentale|Чарты материкового Китая|تصنيفات البر الرئيسي للصين|Furorlistoj de kontinenta Ĉinio
其他地区与全球资料|Other regions and global data|Otras regiones y datos globales|Autres régions et données mondiales|Другие регионы и мировые данные|المناطق الأخرى والبيانات العالمية|Aliaj regionoj kaj tutmondaj datumoj
当前榜单来源覆盖中国内地。歌手和作品档案可查全球公开目录。|Current chart sources cover mainland China. Singer and work profiles are searchable in worldwide public catalogs.|Las fuentes de listas actuales cubren China continental. Los perfiles de cantantes y obras se pueden consultar en catálogos públicos de todo el mundo.|Les sources de classements actuelles couvrent la Chine continentale. Les fiches des chanteurs et des œuvres sont consultables dans des catalogues publics mondiaux.|Текущие источники чартов охватывают материковый Китай. Сведения о певцах и произведениях доступны в мировых открытых каталогах.|تغطي مصادر التصنيفات الحالية البر الرئيسي للصين. ويمكن البحث عن ملفات المغنين والأعمال في الفهارس العامة العالمية.|La nunaj furorlistaj fontoj kovras kontinentan Ĉinion. Profiloj de kantistoj kaj verkoj estas serĉeblaj en tutmondaj publikaj katalogoj.
官方档案与全球样本保留各自统计范围。|Official profiles and global samples retain their respective measurement scopes.|Los perfiles oficiales y las muestras globales conservan sus ámbitos de medición respectivos.|Les profils officiels et les échantillons mondiaux gardent leurs propres périmètres de mesure.|Официальные профили и мировые выборки сохраняют собственные области измерения.|تحتفظ الملفات الرسمية والعينات العالمية بنطاقات القياس الخاصة بها.|Oficialaj profiloj kaj tutmondaj specimenoj konservas siajn proprajn mezurajn ampleksojn.
中国内地公开榜单|Public Mainland China charts|Listas públicas de China continental|Classements publics de Chine continentale|Открытые чарты материкового Китая|التصنيفات العامة في البر الرئيسي للصين|Publikaj furorlistoj de kontinenta Ĉinio
本期已收录的中国内地榜位内暂无该歌手的匹配记录。|No entries match this singer in the Mainland China chart positions collected for this period.|No se encontraron entradas de este cantante en las posiciones recopiladas de China continental para este periodo.|Aucune entrée de ce chanteur dans les positions collectées de Chine continentale pour cette période.|Среди позиций чартов материкового Китая за этот период нет записей этого певца.|لا توجد إدخالات مطابقة لهذا المغني في مراكز التصنيفات المجمّعة للبر الرئيسي للصين خلال هذه الفترة.|Neniu kongrua rikordo de ĉi tiu kantisto en la kolektitaj furorlistaj rangoj de kontinenta Ĉinio por ĉi tiu periodo.
按记录标注地区|Region based on each record|Región indicada en cada registro|Région indiquée dans chaque fiche|Регион по каждой записи|المنطقة حسب كل سجل|Regiono laŭ ĉiu rikordo
暂无收录的演出。|No performances have been recorded.|Todavía no hay actuaciones registradas.|Aucun spectacle n’a été enregistré.|Выступления пока не зарегистрированы.|لا توجد عروض مسجّلة حاليًا.|Ankoraŭ neniu registrita prezentado.
打开导航|Open navigation|Abrir navegación|Ouvrir la navigation|Открыть навигацию|فتح التنقل|Malfermi navigadon
关闭导航|Close navigation|Cerrar navegación|Fermer la navigation|Закрыть навигацию|إغلاق التنقل|Fermi navigadon
当前位置|Current location|Ubicación actual|Emplacement actuel|Текущее расположение|الموقع الحالي|Nuna loko
选择语言|Choose language|Elegir idioma|Choisir la langue|Выбрать язык|اختيار اللغة|Elekti lingvon
切换语言|Switch language|Cambiar idioma|Changer de langue|Сменить язык|تغيير اللغة|Ŝanĝi lingvon
切换界面语言|Switch interface language|Cambiar el idioma de la interfaz|Changer la langue de l’interface|Сменить язык интерфейса|تغيير لغة الواجهة|Ŝanĝi la interfacan lingvon
界面语言|Interface language|Idioma de la interfaz|Langue de l’interface|Язык интерфейса|لغة الواجهة|Interfaca lingvo
切换艺人|Switch artist|Cambiar de artista|Changer d’artiste|Сменить артиста|تغيير الفنان|Ŝanĝi artiston
切换歌手|Switch singer|Cambiar de cantante|Changer de chanteur|Сменить певца|تغيير المغني|Ŝanĝi kantiston
前往歌手库|Go to the singer directory|Ir al directorio de cantantes|Accéder au répertoire des chanteurs|Открыть каталог певцов|الانتقال إلى دليل المغنين|Iri al la kantistaro
浏览歌手库|Browse the singer directory|Explorar el directorio de cantantes|Parcourir le répertoire des chanteurs|Просмотреть каталог певцов|تصفح دليل المغنين|Foliumi la kantistaron
搜索全球歌手，查看公开档案、作品与榜单覆盖。|Find singers worldwide and see their public profiles, works and chart coverage.|Encuentra cantantes de todo el mundo y consulta sus perfiles públicos, obras y cobertura en listas.|Trouvez des chanteurs du monde entier et consultez leurs profils publics, leurs œuvres et leur présence dans les classements.|Найдите певцов со всего мира, их открытые профили, произведения и присутствие в чартах.|ابحث عن مغنين من حول العالم واطّلع على ملفاتهم العامة وأعمالهم وتغطيتهم في التصنيفات.|Trovu kantistojn tutmonde kaj vidu iliajn publikajn profilojn, verkojn kaj furorlistan kovradon.
全球查询|Global search|Búsqueda global|Recherche mondiale|Мировой поиск|البحث العالمي|Tutmonda serĉo
调整关键词，或到全球查询搜索更多歌手。|Change your keyword or use Global search to find more singers.|Cambia la palabra clave o usa la búsqueda global para encontrar más cantantes.|Modifiez le mot-clé ou utilisez la recherche mondiale pour trouver d’autres chanteurs.|Измените запрос или воспользуйтесь мировым поиском, чтобы найти больше певцов.|غيّر كلمة البحث أو استخدم البحث العالمي للعثور على مزيد من المغنين.|Ŝanĝu la ŝlosilvorton aŭ uzu tutmondan serĉon por trovi pliajn kantistojn.
搜索艺人|Search artists|Buscar artistas|Rechercher des artistes|Поиск артистов|البحث عن فنانين|Serĉi artistojn
搜索全球艺人|Search artists worldwide|Buscar artistas de todo el mundo|Rechercher des artistes du monde entier|Поиск артистов по всему миру|البحث عن فنانين حول العالم|Serĉi artistojn tutmonde
搜索全球歌手|Search artists worldwide|Buscar artistas de todo el mundo|Rechercher des artistes du monde entier|Поиск артистов по всему миру|البحث عن فنانين حول العالم|Serĉi artistojn tutmonde
搜索艺人或歌曲|Search artists or songs|Buscar artistas o canciones|Rechercher un artiste ou un titre|Поиск артистов и песен|البحث عن فنانين أو أغانٍ|Serĉi artistojn aŭ kantojn
输入艺人或歌曲名称|Enter an artist or song name|Escribe un nombre de artista o canción|Saisissez le nom d’un artiste ou d’un titre|Введите имя артиста или название песни|أدخل اسم فنان أو أغنية|Enigu artistnomon aŭ kantotitolon
输入艺人名称|Enter an artist name|Escribe el nombre de un artista|Saisissez le nom d’un artiste|Введите имя артиста|أدخل اسم فنان|Enigu artistnomon
输入艺人姓名或别名|Enter an artist name or alias|Escribe un nombre o alias de artista|Saisissez le nom ou l’alias d’un artiste|Введите имя или псевдоним артиста|أدخل اسم الفنان أو اسمه المستعار|Enigu nomon aŭ kaŝnomon de artisto
艺人或歌曲关键词|Artist or song keyword|Palabra clave del artista o canción|Mot-clé artiste ou titre|Имя артиста или название песни|كلمة بحث عن فنان أو أغنية|Ŝlosilvorto pri artisto aŭ kanto
优先查询指定名单，也可搜索平台艺人和榜单歌曲。|Search the featured roster, platform artists, and charted songs.|Busca en la lista destacada, en los perfiles de plataformas y en las canciones de las listas.|Recherchez dans la sélection, les profils des plateformes et les titres classés.|Поиск по подборке, профилям платформ и песням из чартов.|ابحث في القائمة المختارة وملفات المنصات والأغاني المصنّفة.|Serĉu en la elektita listo, ĉe platformaj artistoj kaj en furorlistoj.
没有找到匹配的艺人或歌曲。|No matching artists or songs.|No se encontraron artistas ni canciones.|Aucun artiste ni titre correspondant.|Подходящих артистов или песен не найдено.|لم يُعثر على فنانين أو أغانٍ مطابقة.|Neniu kongrua artisto aŭ kanto.
没有找到匹配的艺人。|No matching artists.|No se encontraron artistas.|Aucun artiste correspondant.|Подходящих артистов не найдено.|لم يُعثر على فنانين مطابقين.|Neniu kongrua artisto.
指定名单|Featured roster|Lista destacada|Sélection d’artistes|Подборка артистов|قائمة الفنانين المختارة|Elektita artistaro
平台档案|Platform profile|Perfil en plataforma|Profil de plateforme|Профиль на платформе|ملف على المنصة|Platforma profilo
曲库档案|Catalog profile|Perfil de catálogo|Profil de catalogue|Профиль в каталоге|ملف في الفهرس|Kataloga profilo
艺人|Artist|Artista|Artiste|Артист|الفنان|Artisto
歌曲|Song|Canción|Titre|Песня|أغنية|Kanto
关闭|Close|Cerrar|Fermer|Закрыть|إغلاق|Fermi
关注|Follow|Seguir|Suivre|Отслеживать|متابعة|Sekvi
取消关注|Unfollow|Dejar de seguir|Ne plus suivre|Перестать отслеживать|إلغاء المتابعة|Ĉesi sekvi
已关注|Following|Siguiendo|Suivi|Отслеживается|تتم المتابعة|Sekvata
刷新数据|Refresh data|Actualizar datos|Actualiser les données|Обновить данные|تحديث البيانات|Refreŝigi datumojn
正在读取…|Loading…|Cargando…|Chargement…|Загрузка…|جارٍ التحميل…|Ŝargado…
正在获取…|Fetching…|Obteniendo datos…|Récupération…|Получение данных…|جارٍ جلب البيانات…|Ricevado…
正在载入艺人看板…|Loading the artist dashboard…|Cargando el panel del artista…|Chargement du tableau de bord artiste…|Загрузка панели артиста…|جارٍ تحميل لوحة الفنان…|Ŝargado de la artista panelo…
各项数据的来源与覆盖范围见页面标注|Sources and coverage are listed with each dataset.|La fuente y la cobertura se indican junto a cada conjunto de datos.|La source et la couverture sont indiquées pour chaque jeu de données.|Источники и охват указаны рядом с каждым набором данных.|يظهر المصدر ونطاق التغطية بجانب كل مجموعة بيانات.|Fontoj kaj kovrado estas indikitaj apud ĉiu datumaro.
本次读取|Live retrieval|Consulta en directo|Relevé direct|Получено сейчас|جلب مباشر|Rekte ricevita
近期缓存|Recent cache|Caché reciente|Cache récent|Недавний кэш|ذاكرة مؤقتة حديثة|Lastatempa kaŝmemoro
已保存快照|Saved snapshot|Captura guardada|Instantané enregistré|Сохранённый снимок|لقطة محفوظة|Konservita momentfoto
采集快照|Data snapshot|Captura de datos|Instantané des données|Снимок данных|لقطة بيانات|Datum-momentfoto
快照|Snapshot|Captura|Instantané|Снимок|لقطة|Momentfoto
来源暂不可用|Source temporarily unavailable|Fuente no disponible temporalmente|Source temporairement indisponible|Источник временно недоступен|المصدر غير متاح مؤقتًا|Fonto provizore neatingebla
已查询，暂无作品|Lookup complete. No works found.|Consulta completada. Sin obras.|Recherche terminée. Aucune œuvre.|Поиск завершён. Произведения не найдены.|اكتمل البحث. لا أعمال متاحة.|Serĉo finita. Neniu verko trovita.
平台未返回档案|No profile returned by the platform|La plataforma no devolvió un perfil|La plateforme n’a renvoyé aucun profil|Платформа не вернула профиль|لم تُرجع المنصة ملفًا|La platformo ne liveris profilon
状态待核实|Status pending verification|Estado por verificar|Statut à vérifier|Статус требует проверки|الحالة قيد التحقق|Statuso kontrolenda
暂无数据|No data available|Sin datos disponibles|Aucune donnée disponible|Нет данных|لا توجد بيانات متاحة|Neniuj datumoj disponeblas
暂无记录|No records|Sin registros|Aucun enregistrement|Нет записей|لا توجد سجلات|Neniu rikordo
时间未知|Time unknown|Hora desconocida|Heure inconnue|Время неизвестно|الوقت غير معروف|Horo nekonata
北京时间|Beijing time|Hora de Pekín|Heure de Pékin|Пекинское время|بتوقيت بكين|Pekina tempo
官方来源|Official source|Fuente oficial|Source officielle|Официальный источник|مصدر رسمي|Oficiala fonto
来源|Source|Fuente|Source|Источник|المصدر|Fonto
出处|Source|Fuente|Source|Источник|المصدر|Fonto
核验来源|Verification source|Fuente de verificación|Source de vérification|Источник проверки|مصدر التحقق|Kontrolfonto
官方档案|Official profile|Perfil oficial|Profil officiel|Официальный профиль|الملف الرسمي|Oficiala profilo
档案待核对|Profile pending verification|Perfil por verificar|Profil à vérifier|Профиль требует проверки|الملف قيد التحقق|Profilo kontrolenda
已有观测|Data available|Datos disponibles|Données disponibles|Данные имеются|بيانات متاحة|Datumoj disponeblas
暂无已接入指标|No connected metrics|Sin métricas conectadas|Aucun indicateur connecté|Нет подключённых показателей|لا مؤشرات مرتبطة|Neniu konektita mezuro
指标|Metric|Métrica|Indicateur|Показатель|المؤشر|Mezuro
数值|Value|Valor|Valeur|Значение|القيمة|Valoro
来源与时间|Source and time|Fuente y fecha|Source et date|Источник и время|المصدر والوقت|Fonto kaj tempo
地区|Market|Mercado|Marché|Регион|المنطقة|Merkato
查看来源|View source|Ver fuente|Voir la source|Смотреть источник|عرض المصدر|Vidi la fonton
原始数据|Raw data|Datos originales|Données brutes|Исходные данные|البيانات الأصلية|Originalaj datumoj
查看原榜|View original chart|Ver lista original|Voir le classement original|Смотреть исходный чарт|عرض التصنيف الأصلي|Vidi la originan furorliston
查看榜单|View charts|Ver listas|Voir les classements|Смотреть чарты|عرض التصنيفات|Vidi furorlistojn
查看公开数据来源|View public data sources|Ver fuentes públicas|Voir les sources publiques|Смотреть открытые источники|عرض مصادر البيانات العامة|Vidi publikajn datumfontojn
音乐消费|Music consumption|Consumo musical|Consommation musicale|Потребление музыки|استهلاك الموسيقى|Muzikkonsumado
作品与听众|Works & listeners|Obras y oyentes|Œuvres et auditeurs|Произведения и слушатели|الأعمال والمستمعون|Verkoj kaj aŭskultantoj
近一年曝光|Past-year exposure|Visibilidad del último año|Visibilité sur un an|Публичность за год|الظهور خلال العام الماضي|Videbleco dum la pasinta jaro
现场需求|Live demand|Demanda en directo|Demande de concerts|Спрос на концерты|الطلب على العروض الحية|Postulo je koncertoj
社交热度|Social attention|Atención en redes|Attention sur les réseaux|Внимание в соцсетях|الاهتمام على وسائل التواصل|Atento en sociaj retoj
海外参考|International reference|Referencia internacional|Référence internationale|Международные данные|مرجع دولي|Internacia referenco
海外|Overseas|En el extranjero|À l’étranger|За рубежом|خارج البلاد|Eksterlande
全球|Global|Global|Mondial|Весь мир|عالمي|Tutmonda
全球自愿提交样本|Global opt-in sample|Muestra voluntaria global|Échantillon mondial volontaire|Мировая добровольная выборка|عينة عالمية طوعية|Tutmonda volontula specimeno
地区未标注|Market unspecified|Mercado sin indicar|Marché non précisé|Регион не указан|المنطقة غير محددة|Merkato nespecifita
节目与影视|TV & film|Televisión y cine|Télévision et cinéma|ТВ и кино|التلفزيون والسينما|Televido kaj filmoj
现场演出|Live performances|Actuaciones en directo|Spectacles en direct|Живые выступления|عروض حية|Vivaj prezentoj
社交动态|Social activity|Actividad en redes|Activité sur les réseaux|Активность в соцсетях|نشاط وسائل التواصل|Socireta agado
品牌合作|Brand partnerships|Colaboraciones de marca|Partenariats de marque|Партнёрства с брендами|شراكات العلامات التجارية|Markaj partnerecoj
媒体报道|Press coverage|Cobertura mediática|Couverture médiatique|Освещение в СМИ|التغطية الإعلامية|Gazetara raportado
音乐发行|Music releases|Lanzamientos musicales|Sorties musicales|Музыкальные релизы|الإصدارات الموسيقية|Muzikeldonoj
已播出|Aired|Emitido|Diffusé|Вышло в эфир|بُثّ|Elsendita
已举行|Held|Celebrado|A eu lieu|Состоялось|أُقيم|Okazinta
已公示|Announced|Anunciado|Annoncé|Объявлено|مُعلن|Anoncita
已排期|Scheduled|Programado|Prévu|Запланировано|مُجدول|Planita
已取消|Cancelled|Cancelado|Annulé|Отменено|أُلغي|Nuligita
已披露|Disclosed|Divulgado|Rendu public|Раскрыто|أُفصح عنه|Publikigita
曾公示 · 举行待核实|Announced · occurrence unverified|Anunciado · realización por verificar|Annoncé · tenue à vérifier|Объявлено · проведение не подтверждено|مُعلن · الإقامة قيد التحقق|Anoncita · okazo kontrolenda
本地导入|Local import|Importación local|Import local|Локальный импорт|استيراد محلي|Loka importo
全部|All|Todo|Tout|Все|الكل|Ĉiuj
  `);

  registerLines(`
公开来源暂无数值|No figures from public sources|Sin cifras de fuentes públicas|Aucun chiffre de source publique|Нет данных открытых источников|لا أرقام من المصادر العامة|Neniuj ciferoj el publikaj fontoj
本期已收录的榜位内暂无该艺人的匹配记录。|No entries for this artist in the chart positions collected for this period.|No hay entradas para este artista en las posiciones recopiladas del periodo.|Aucune entrée pour cet artiste dans les positions collectées sur la période.|В собранных позициях чартов за этот период нет записей об артисте.|لا توجد إدخالات لهذا الفنان ضمن المراكز المجمّعة لهذه الفترة.|Neniu rikordo pri ĉi tiu artisto en la kolektitaj pozicioj de la periodo.
本期还没有可用于核对的榜单数据。|No chart data is available to verify this period.|No hay datos de listas para verificar este periodo.|Aucune donnée de classement ne permet de vérifier cette période.|Нет данных чартов для проверки этого периода.|لا تتوفر بيانات تصنيف للتحقق من هذه الفترة.|Neniuj furorlistaj datumoj por kontroli ĉi tiun periodon.
原榜与日期|Original chart and date|Lista original y fecha|Classement d’origine et date|Исходный чарт и дата|التصنيف الأصلي والتاريخ|Origina furorlisto kaj dato
名次|Rank|Posición|Rang|Место|الترتيب|Rango
排名|Rank|Posición|Rang|Место|الترتيب|Rango
播放变化|Change in plays|Variación de reproducciones|Évolution des écoutes|Изменение числа прослушиваний|التغير في مرات التشغيل|Ŝanĝo de aŭskultoj
正在查询已关联平台的曲库。|Looking up linked platform catalogs.|Consultando los catálogos de las plataformas vinculadas.|Recherche dans les catalogues des plateformes associées.|Выполняется поиск в каталогах связанных платформ.|جارٍ البحث في فهارس المنصات المرتبطة.|Serĉado en katalogoj de ligitaj platformoj.
当前没有可列出的已关联曲库。|No linked platform catalogs to display.|No hay catálogos vinculados para mostrar.|Aucun catalogue associé à afficher.|Нет связанных каталогов для отображения.|لا توجد فهارس مرتبطة لعرضها.|Neniuj ligitaj katalogoj por montri.
查看窗口内已采集的榜单历史|View collected chart history in this period|Ver el historial recopilado del periodo|Voir l’historique des classements collectés sur la période|Смотреть собранную историю чартов за период|عرض سجل التصنيفات المجمّع خلال الفترة|Vidi la kolektitan furorlistan historion de la periodo
日期|Date|Fecha|Date|Дата|التاريخ|Dato
原榜|Original chart|Lista original|Classement d’origine|Исходный чарт|التصنيف الأصلي|Origina furorlisto
本期暂无可核验的抖音、微信或微博公开指数。|No verifiable public Douyin, WeChat, or Weibo index for this period.|No hay índices públicos verificables de Douyin, WeChat o Weibo para este periodo.|Aucun indice public vérifiable de Douyin, WeChat ou Weibo sur cette période.|За этот период нет проверяемых открытых индексов Douyin, WeChat или Weibo.|لا يوجد مؤشر عام قابل للتحقق من دوين أو وي تشات أو ويبو لهذه الفترة.|Neniu kontrolebla publika indekso de Douyin, WeChat aŭ Weibo en ĉi tiu periodo.
平台|Platform|Plataforma|Plateforme|Платформа|المنصة|Platformo
原始指标|Original metric|Métrica original|Indicateur d’origine|Исходный показатель|المؤشر الأصلي|Origina mezuro
数据时间|Data timestamp|Fecha de los datos|Date des données|Время данных|توقيت البيانات|Tempo de la datumoj
中文维基百科条目阅读量|Chinese Wikipedia article views|Visitas al artículo de Wikipedia en chino|Consultations de l’article Wikipédia chinois|Просмотры статьи в китайской Википедии|مشاهدات مقال ويكيبيديا الصينية|Vizitoj al la artikolo en la ĉina Vikipedio
全球读者访问该条目的次数。|Visits to this article by readers worldwide.|Visitas a este artículo de lectores de todo el mundo.|Consultations de cet article par des lecteurs du monde entier.|Число посещений статьи читателями со всего мира.|عدد زيارات هذا المقال من قراء حول العالم.|Vizitoj al ĉi tiu artikolo de legantoj tutmonde.
查看逐日记录|View daily records|Ver registros diarios|Voir les données quotidiennes|Смотреть ежедневные записи|عرض السجلات اليومية|Vidi ĉiutagajn rikordojn
UTC 日期|UTC date|Fecha UTC|Date UTC|Дата UTC|التاريخ بالتوقيت العالمي|Dato laŭ UTC
阅读次数|Views|Visitas|Consultations|Просмотры|المشاهدات|Vizitoj
筛选曝光类型|Filter exposure type|Filtrar tipo de exposición|Filtrer par type de visibilité|Фильтр по типу публичности|تصفية نوع الظهور|Filtri specon de videbleco
正在读取活动来源。|Loading activity sources.|Cargando fuentes de actividad.|Chargement des sources d’activité.|Загрузка источников событий.|جارٍ تحميل مصادر النشاط.|Ŝargado de fontoj pri agado.
这个范围内暂无可核验的曝光记录。|No verifiable exposure records in this range.|No hay registros de exposición verificables en este intervalo.|Aucune trace de visibilité vérifiable sur cette période.|Нет проверяемых записей о публичности за этот период.|لا توجد سجلات ظهور قابلة للتحقق في هذا النطاق.|Neniuj kontroleblaj rikordoj pri videbleco en ĉi tiu intervalo.
曲库和榜单已提供部分作品证据。作品播放占比、回访与付费需要同口径的来源数据。|Catalogs and charts cover some works. Play share, returning listeners, and payments need comparable source data.|Los catálogos y las listas cubren algunas obras. La cuota de reproducciones, los oyentes recurrentes y los pagos requieren datos comparables.|Les catalogues et classements couvrent certaines œuvres. Parts d’écoute, auditeurs récurrents et paiements exigent des données comparables.|Каталоги и чарты охватывают часть работ. Для долей прослушиваний, возвратов и платежей нужны сопоставимые данные.|تغطي الفهارس والتصنيفات بعض الأعمال. تتطلب حصة التشغيل وعودة المستمعين والمدفوعات بيانات متجانسة.|Katalogoj kaj furorlistoj kovras kelkajn verkojn. Aŭskultopartoj, revenantaj aŭskultantoj kaj pagoj bezonas kompareblajn datumojn.
当前暂无可核验的作品结构、回访听众或付费数据。|No verifiable data on catalog mix, returning listeners, or payments.|No hay datos verificables sobre el catálogo, los oyentes recurrentes o los pagos.|Aucune donnée vérifiable sur le catalogue, les auditeurs récurrents ou les paiements.|Нет проверяемых данных о составе каталога, вернувшихся слушателях или платежах.|لا توجد بيانات قابلة للتحقق عن توزيع الأعمال أو عودة المستمعين أو المدفوعات.|Neniuj kontroleblaj datumoj pri la katalogo, revenantaj aŭskultantoj aŭ pagoj.
已关联平台的榜单覆盖待核实|Chart coverage of linked platforms is unverified|Cobertura de listas de plataformas vinculadas por verificar|Couverture des classements des plateformes associées à vérifier|Охват чартов связанных платформ требует проверки|تغطية تصنيفات المنصات المرتبطة قيد التحقق|Kovrado de furorlistoj en ligitaj platformoj kontrolenda
听歌平台|Listening platform|Plataforma de escucha|Plateforme d’écoute|Платформа прослушивания|منصة الاستماع|Aŭskultoplatformo
听众与播放按来源的完整统计窗口展示。|Listeners and plays follow each source’s full reporting window.|Los oyentes y las reproducciones siguen el periodo completo de cada fuente.|Les auditeurs et écoutes suivent la période complète de chaque source.|Слушатели и прослушивания показаны за полный период каждого источника.|يُعرض المستمعون ومرات التشغيل حسب الفترة الكاملة لكل مصدر.|Aŭskultantoj kaj aŭskultoj sekvas la plenan periodon de ĉiu fonto.
已接入公开榜单。听众、完整播放及付费数据待公开来源。|Public charts are connected. Listener counts, complete plays, and payment data await public sources.|Las listas públicas están conectadas. Faltan fuentes públicas de oyentes, reproducciones completas y pagos.|Les classements publics sont connectés. Les données d’auditeurs, d’écoutes complètes et de paiements attendent une source publique.|Открытые чарты подключены. Для слушателей, полных прослушиваний и платежей ожидаются открытые источники.|التصنيفات العامة متصلة. أعداد المستمعين والتشغيل الكامل والمدفوعات بانتظار مصادر عامة.|Publikaj furorlistoj estas konektitaj. Datumoj pri aŭskultantoj, kompletaj aŭskultoj kaj pagoj atendas publikajn fontojn.
近 30 天去重听众|Unique listeners (30 days)|Oyentes únicos (30 días)|Auditeurs uniques (30 jours)|Уникальные слушатели (30 дней)|المستمعون الفريدون (30 يومًا)|Unikaj aŭskultantoj (30 tagoj)
近 7 天完整播放|Complete plays (7 days)|Reproducciones completas (7 días)|Écoutes complètes (7 jours)|Полные прослушивания (7 дней)|مرات التشغيل الكامل (7 أيام)|Kompletaj aŭskultoj (7 tagoj)
较前 7 天播放变化|Play change vs. the prior 7 days|Variación frente a los 7 días anteriores|Évolution par rapport aux 7 jours précédents|Изменение к предыдущим 7 дням|تغير التشغيل مقارنةً بالأيام السبعة السابقة|Ŝanĝo kontraŭ la antaŭaj 7 tagoj
同源等长窗口|Equal periods from the same source|Periodos iguales de la misma fuente|Périodes de même durée et de même source|Равные периоды из одного источника|فترتان متساويتان من المصدر نفسه|Samlongaj periodoj el la sama fonto
等待同口径对照数据|Comparable data pending|Datos comparables pendientes|Données comparables en attente|Сопоставимые данные ожидаются|بانتظار بيانات قابلة للمقارنة|Kompareblaj datumoj atendataj
本期上榜录音|Charted recordings|Grabaciones en listas|Enregistrements classés|Записи в чартах|التسجيلات المصنّفة|Registradoj en furorlistoj
上榜录音|Charted recordings|Grabaciones en listas|Enregistrements classés|Записи в чартах|التسجيلات المصنّفة|Registradoj en furorlistoj
按平台和录音标识计数|Counted by platform and recording ID|Recuento por plataforma e ID de grabación|Comptés par plateforme et identifiant d’enregistrement|Подсчёт по платформе и идентификатору записи|العد حسب المنصة ومعرف التسجيل|Kalkulitaj laŭ platformo kaj registra identigilo
最佳原榜名次|Best original chart rank|Mejor posición original|Meilleur rang d’origine|Лучшее место в исходном чарте|أفضل مركز في التصنيف الأصلي|Plej bona origina furorlista rango
最佳原榜|Best chart rank|Mejor posición|Meilleur rang|Лучшее место в чарте|أفضل ترتيب|Plej bona rango
暂无匹配榜位|No matching chart position|Sin posición coincidente|Aucun rang correspondant|Нет подходящей позиции в чарте|لا يوجد ترتيب مطابق|Neniu kongrua furorlista pozicio
有观测的关联榜单|Linked charts with observations|Listas vinculadas con datos|Classements associés avec données|Связанные чарты с данными|التصنيفات المرتبطة ذات البيانات|Ligitaj furorlistoj kun datumoj
近一年曝光记录|Exposure records (12 months)|Registros de exposición (12 meses)|Traces de visibilité (12 mois)|Записи о публичности (12 месяцев)|سجلات الظهور (12 شهرًا)|Rikordoj pri videbleco (12 monatoj)
内地已收录来源|Collected mainland China sources|Fuentes recopiladas de China continental|Sources collectées en Chine continentale|Собранные источники материкового Китая|المصادر المجمّعة من البر الرئيسي للصين|Kolektitaj fontoj el kontinenta Ĉinio
本期暂无可绘制的同源趋势。|No comparable series from one source for this period.|No hay series comparables de una misma fuente en este periodo.|Aucune série comparable de même source sur cette période.|За этот период нет сопоставимого ряда из одного источника.|لا توجد سلسلة قابلة للمقارنة من مصدر واحد لهذه الفترة.|Neniu komparebla serio el unu fonto en ĉi tiu periodo.
听众与播放沿用各平台口径。公开榜单保留原榜名次、日期与覆盖范围。|Listener and play counts follow each platform’s definitions. Public charts retain their ranks, dates, and scope.|Los oyentes y las reproducciones siguen las definiciones de cada plataforma. Las listas conservan posiciones, fechas y cobertura.|Les auditeurs et écoutes suivent les définitions des plateformes. Les classements publics conservent rangs, dates et périmètre.|Слушатели и прослушивания учитываются по правилам платформ. Публичные чарты сохраняют места, даты и охват.|تتبع أعداد المستمعين والتشغيل تعريف كل منصة. تحتفظ التصنيفات العامة بترتيبها وتواريخها ونطاقها.|Aŭskultantoj kaj aŭskultoj sekvas la difinojn de ĉiu platformo. Publikaj furorlistoj konservas rangojn, datojn kaj amplekson.
音乐走势|Music trends|Tendencias musicales|Tendances musicales|Музыкальные тренды|اتجاهات الموسيقى|Muzikaj tendencoj
本期公开榜单|Public charts in this period|Listas públicas del periodo|Classements publics de la période|Публичные чарты за период|التصنيفات العامة لهذه الفترة|Publikaj furorlistoj de la periodo
QQ 音乐抖音热歌榜|QQ Music Douyin Hits chart|Lista QQ Music de éxitos en Douyin|Classement des titres Douyin sur QQ Music|Чарт хитов Douyin на QQ Music|تصنيف أغاني دوين الرائجة على QQ Music|Furorlisto de Douyin ĉe QQ Music
按抖音热门歌曲在 QQ 音乐内的播放热度排名，每周四更新。|Ranks songs trending on Douyin by play activity within QQ Music. Updated Thursdays.|Clasifica canciones de tendencia en Douyin según sus reproducciones en QQ Music. Se actualiza los jueves.|Classe les titres tendance sur Douyin selon leurs écoutes dans QQ Music. Mise à jour le jeudi.|Песни, популярные в Douyin, ранжируются по прослушиваниям в QQ Music. Обновление по четвергам.|يرتّب أغاني دوين الرائجة بحسب تشغيلها داخل QQ Music. يُحدّث كل خميس.|Rangas furorajn kantojn de Douyin laŭ aŭskultoj en QQ Music. Ĝisdatigo ĵaŭde.
上榜或曲库返回记录按平台展示。作品贡献和听众沉淀采用同一来源的完整口径。|Entries from charts and catalogs are shown by platform. Work contributions and returning listeners use a consistent source and definition.|Los registros de listas y catálogos se muestran por plataforma. La contribución de las obras y la recurrencia usan una fuente y una definición comunes.|Les entrées des classements et catalogues sont affichées par plateforme. La contribution des œuvres et la fidélisation suivent une même source et définition.|Записи из чартов и каталогов показаны по платформам. Вклад работ и повторные слушатели учитываются по одному источнику и методике.|تُعرض سجلات التصنيفات والفهارس حسب المنصة. يعتمد إسهام الأعمال وعودة المستمعين على مصدر وتعريف موحّدين.|Rikordoj el furorlistoj kaj katalogoj aperas laŭ platformo. Verka kontribuo kaj revenantaj aŭskultantoj uzas saman fonton kaj difinon.
作品结构与付费|Catalog mix & payments|Composición del catálogo y pagos|Composition du catalogue et paiements|Состав каталога и платежи|توزيع الأعمال والمدفوعات|Kataloga konsisto kaj pagoj
平台返回作品|Works returned by platforms|Obras devueltas por las plataformas|Œuvres renvoyées par les plateformes|Работы, возвращённые платформами|الأعمال التي أرجعتها المنصات|Verkoj liveritaj de platformoj
抖音、微信、微博各自保留指数原值与数据时间。|Douyin, WeChat, and Weibo signals retain their original values and timestamps.|Los índices de Douyin, WeChat y Weibo conservan sus valores y fechas originales.|Les indices Douyin, WeChat et Weibo conservent leurs valeurs et dates d’origine.|Индексы Douyin, WeChat и Weibo сохраняют исходные значения и время сбора.|تحتفظ مؤشرات دوين ووي تشات وويبو بقيمها وأوقاتها الأصلية.|Indeksoj de Douyin, WeChat kaj Weibo konservas siajn originajn valorojn kaj tempojn.
中国内地平台信号|Mainland China platform signals|Indicadores de plataformas de China continental|Signaux des plateformes de Chine continentale|Сигналы платформ материкового Китая|مؤشرات منصات البر الرئيسي للصين|Signaloj de platformoj en kontinenta Ĉinio
按发生日期整理节目、演出、作品发行、社交、媒体和品牌动态。每条附出处。|Shows, performances, releases, social activity, media, and brand partnerships are ordered by date. Each entry includes a source.|Programas, actuaciones, lanzamientos, redes, medios y colaboraciones se ordenan por fecha. Cada registro incluye su fuente.|Émissions, spectacles, sorties, activité sociale, médias et partenariats sont classés par date. Chaque entrée cite sa source.|Программы, выступления, релизы, соцсети, публикации и партнёрства упорядочены по дате. У каждой записи есть источник.|تُرتّب البرامج والعروض والإصدارات وأنشطة التواصل والإعلام والشراكات حسب التاريخ. لكل سجل مصدر.|Programoj, prezentoj, eldonoj, socireta agado, gazetara raportado kaj partnerecoj estas ordigitaj laŭ dato. Ĉiu rikordo havas fonton.
按场次区分已公示与已举行。净售票、可售库存和入场数据按实际票务口径展示。|Announced and completed events are listed separately. Net tickets sold, available inventory, and admissions follow the ticketing source’s definitions.|Los eventos anunciados y celebrados se muestran por separado. Las ventas netas, la disponibilidad y las entradas siguen las definiciones de la fuente de venta.|Les événements annoncés et tenus sont séparés. Ventes nettes, places disponibles et entrées suivent les définitions de la billetterie.|Объявленные и состоявшиеся события разделены. Чистые продажи, доступные билеты и посещения показаны по методике билетного источника.|تُعرض الفعاليات المعلنة والمقامة منفصلة. تُعرض صافي المبيعات والتذاكر المتاحة والدخول حسب تعريفات مصدر التذاكر.|Anoncitaj kaj okazintaj eventoj aperas aparte. Netaj vendoj, disponeblaj biletoj kaj eniroj sekvas la difinojn de la biletfonto.
最近 12 个月的现场记录|Live records over the past 12 months|Registros en directo de los últimos 12 meses|Événements des 12 derniers mois|Выступления за последние 12 месяцев|سجلات العروض الحية في آخر 12 شهرًا|Vivaj eventoj dum la lastaj 12 monatoj
暂无收录的内地演出。|No mainland China performances recorded.|No hay actuaciones registradas en China continental.|Aucun spectacle enregistré en Chine continentale.|Нет записей о выступлениях в материковом Китае.|لا توجد عروض مسجلة في البر الرئيسي للصين.|Neniuj registritaj prezentoj en kontinenta Ĉinio.
当前窗口暂无已公示场次。|No announced events in this period.|No hay eventos anunciados en este periodo.|Aucun événement annoncé sur cette période.|За этот период нет объявленных событий.|لا توجد فعاليات معلنة في هذه الفترة.|Neniuj anoncitaj eventoj en ĉi tiu periodo.
票务观测|Ticketing data|Datos de venta de entradas|Données de billetterie|Билетные данные|بيانات التذاكر|Biletaj datumoj
官方档案与全球样本独立展示，保留各自统计范围。|Official profiles and global samples are shown separately with their original coverage.|Los perfiles oficiales y las muestras globales se muestran por separado con su cobertura original.|Les profils officiels et échantillons mondiaux sont séparés et conservent leur périmètre d’origine.|Официальные профили и мировые выборки показаны отдельно с исходным охватом.|تُعرض الملفات الرسمية والعينات العالمية منفصلة مع الاحتفاظ بنطاق كل منها.|Oficialaj profiloj kaj tutmondaj specimenoj aperas aparte kun sia origina kovrado.
平台身份待关联|Platform identity not yet linked|Identidad de plataforma pendiente de vincular|Identité de plateforme à associer|Профиль платформы не связан|لم تُربط هوية المنصة بعد|Platforma identeco ankoraŭ ne ligita
音乐走势范围|Music trend range|Intervalo de tendencias musicales|Période des tendances musicales|Период музыкального тренда|الفترة الزمنية لاتجاهات الموسيقى|Periodo de muzikaj tendencoj
艺人看板分区|Artist dashboard sections|Secciones del panel del artista|Sections du tableau de bord artiste|Разделы панели артиста|أقسام لوحة الفنان|Sekcioj de la artista panelo
授权日播放量|Authorized daily plays|Reproducciones diarias autorizadas|Écoutes quotidiennes autorisées|Прослушивания в день, авторизованные данные|التشغيل اليومي المصرّح به|Rajtigitaj ĉiutagaj aŭskultoj
原榜名次|Original chart rank|Posición en la lista original|Rang du classement d’origine|Место в исходном чарте|الترتيب في التصنيف الأصلي|Rango en la origina furorlisto
授权日播放量趋势|Authorized daily play trend|Tendencia de reproducciones diarias autorizadas|Tendance des écoutes quotidiennes autorisées|Динамика дневных прослушиваний, авторизованные данные|اتجاه التشغيل اليومي المصرّح به|Tendenco de rajtigitaj ĉiutagaj aŭskultoj
原榜名次趋势|Original chart rank trend|Evolución de la posición original|Évolution du rang d’origine|Динамика мест в исходном чарте|اتجاه الترتيب في التصنيف الأصلي|Tendenco de rango en la origina furorlisto
活动标记|Event markers|Marcadores de eventos|Marqueurs d’événements|Отметки событий|علامات الفعاليات|Eventomarkiloj
统计日期|Reporting date|Fecha de los datos|Date des données|Дата отчёта|تاريخ الإبلاغ|Raporta dato
收听与榜单趋势|Listening and chart trends|Tendencias de escucha y listas|Tendances d’écoute et de classement|Динамика прослушиваний и чартов|اتجاهات الاستماع والتصنيفات|Tendencoj de aŭskultado kaj furorlistoj
当前暂无授权日播放量或原榜名次观测。|No authorized daily plays or original chart placements are available.|No hay reproducciones diarias autorizadas ni posiciones de listas originales disponibles.|Aucune donnée d’écoute quotidienne autorisée ni de rang d’origine disponible.|Нет авторизованных данных о дневных прослушиваниях или местах в исходных чартах.|لا تتوفر بيانات التشغيل اليومي المصرّح به أو مراكز التصنيف الأصلي.|Neniuj rajtigitaj ĉiutagaj aŭskultoj aŭ originaj furorlistaj rangoj disponeblas.
观测序列|Data series|Serie de datos|Série de données|Ряд данных|سلسلة البيانات|Datumserio
缺测区间留空|Missing dates are left blank|Las fechas sin datos quedan en blanco|Les dates sans données restent vides|Пропуски данных оставлены пустыми|تُترك التواريخ بلا بيانات فارغة|Mankantaj datoj restas malplenaj
第 1 名在最上方|Rank 1 is at the top|El primer puesto aparece arriba|Le rang 1 est en haut|Первое место расположено сверху|المركز الأول في الأعلى|La unua rango estas supre
  `);

  registerLines(`
歌手|Artist|Artista|Artiste|Артист|الفنان|Artisto
已收录歌手|Featured artist|Artista destacado|Artiste de la sélection|Артист из подборки|فنان من القائمة المختارة|Elektita artisto
搜索歌手或歌曲|Search artists or songs|Buscar artistas o canciones|Rechercher un artiste ou un titre|Поиск артистов и песен|البحث عن فنانين أو أغانٍ|Serĉi artistojn aŭ kantojn
输入歌手或歌曲名称|Enter an artist or song name|Escribe un nombre de artista o canción|Saisissez le nom d’un artiste ou d’un titre|Введите имя артиста или название песни|أدخل اسم فنان أو أغنية|Enigu nomon de artisto aŭ kantotitolon
歌手或歌曲关键词|Artist or song keyword|Palabra clave del artista o canción|Mot-clé artiste ou titre|Имя артиста или название песни|كلمة بحث عن فنان أو أغنية|Ŝlosilvorto pri artisto aŭ kanto
全球歌手来自公开音乐目录，歌曲搜索覆盖已收录榜单。|Artist search uses a worldwide public music catalog. Song search covers collected charts.|La búsqueda de artistas usa un catálogo musical público mundial. La de canciones abarca las listas recopiladas.|La recherche d’artistes utilise un catalogue musical public mondial. Les titres proviennent des classements collectés.|Поиск артистов использует мировой открытый музыкальный каталог. Поиск песен охватывает собранные чарты.|يستخدم البحث عن الفنانين فهرسًا موسيقيًا عامًا عالميًا. ويشمل البحث عن الأغاني التصنيفات المجمّعة.|La artistoserĉo uzas tutmondan publikan muzikkatalogon. Kantoserĉo kovras kolektitajn furorlistojn.
没有找到匹配的歌手或歌曲。|No matching artists or songs.|No se encontraron artistas ni canciones.|Aucun artiste ni titre correspondant.|Подходящих артистов или песен не найдено.|لم يُعثر على فنانين أو أغانٍ مطابقة.|Neniu kongrua artisto aŭ kanto.
正在搜索全球歌手…|Searching artists worldwide…|Buscando artistas de todo el mundo…|Recherche d’artistes dans le monde…|Поиск артистов по всему миру…|جارٍ البحث عن فنانين حول العالم…|Serĉado de artistoj tutmonde…
全球检索暂时无法读取。|Worldwide search is temporarily unavailable.|La búsqueda mundial no está disponible temporalmente.|La recherche mondiale est temporairement indisponible.|Мировой поиск временно недоступен.|البحث العالمي غير متاح مؤقتًا.|Tutmonda serĉo provizore ne disponeblas.
全球检索暂时无法读取，当前显示可用的公开档案。|Worldwide search is temporarily unavailable. Available public profiles are shown.|La búsqueda mundial no está disponible temporalmente. Se muestran los perfiles públicos disponibles.|La recherche mondiale est temporairement indisponible. Les profils publics disponibles sont affichés.|Мировой поиск временно недоступен. Показаны доступные открытые профили.|البحث العالمي غير متاح مؤقتًا. تظهر الملفات العامة المتاحة.|Tutmonda serĉo provizore ne disponeblas. Aperas la disponeblaj publikaj profiloj.
正在显示带日期的公开档案快照。|Showing a dated snapshot of public profiles.|Se muestra una captura fechada de los perfiles públicos.|Un instantané daté des profils publics est affiché.|Показан датированный снимок открытых профилей.|تظهر لقطة مؤرخة للملفات العامة.|Aperas datita momentfoto de publikaj profiloj.
正在获取艺人资料…|Loading artist information…|Cargando los datos del artista…|Chargement des données de l’artiste…|Загрузка данных артиста…|جارٍ تحميل بيانات الفنان…|Ŝargado de artistaj datumoj…
正在载入公开榜单…|Loading public charts…|Cargando listas públicas…|Chargement des classements publics…|Загрузка открытых чартов…|جارٍ تحميل التصنيفات العامة…|Ŝargado de publikaj furorlistoj…
榜单暂时无法载入|Charts temporarily unavailable|Listas no disponibles temporalmente|Classements temporairement indisponibles|Чарты временно недоступны|التصنيفات غير متاحة مؤقتًا|Furorlistoj provizore ne disponeblas
稍后可重新获取数据。|You can refresh the data later.|Puedes actualizar los datos más tarde.|Vous pourrez actualiser les données plus tard.|Данные можно обновить позже.|يمكنك تحديث البيانات لاحقًا.|Vi povas refreŝigi la datumojn poste.
请启用 JavaScript 以使用声势音乐数据工作台。|Enable JavaScript to use the Shengshi music data workspace.|Activa JavaScript para usar el área de datos musicales de Shengshi.|Activez JavaScript pour utiliser l’espace de données musicales Shengshi.|Включите JavaScript, чтобы пользоваться музыкальными данными Shengshi.|فعّل JavaScript لاستخدام مساحة بيانات الموسيقى في Shengshi.|Ŝaltu JavaScript por uzi la muzikan datumlaborspacon de Shengshi.
已关联平台|Linked platforms|Plataformas vinculadas|Plateformes associées|Связанные платформы|المنصات المرتبطة|Ligitaj platformoj
平台资料待核实|Platform data pending verification|Datos de plataforma por verificar|Données de plateforme à vérifier|Данные платформы требуют проверки|بيانات المنصة قيد التحقق|Platformaj datumoj kontrolendaj
独立于原榜|Separate from the original chart|Separado de la lista original|Séparé du classement d’origine|Отдельно от исходного чарта|منفصل عن التصنيف الأصلي|Aparte de la origina furorlisto
QQ 音乐|QQ Music|QQ Music|QQ Music|QQ Music|QQ Music|QQ Music
Apple Music 中国区|Apple Music China|Apple Music China|Apple Music Chine|Apple Music Китай|Apple Music الصين|Apple Music en Ĉinio
获取于|Retrieved at|Consultado el|Collecté le|Получено|جُلب في|Ricevita je
采集于|Collected at|Recopilado el|Collecté le|Собрано|جُمع في|Kolektita je
至|to|a|au|—|إلى|ĝis
自|Since|Desde|Depuis|С|منذ|Ekde
截至|Through|Hasta|Au|По состоянию на|حتى|Ĝis
· 曲库档案|· Catalog profile|· Perfil de catálogo|· Profil de catalogue|· Профиль каталога|· ملف في الفهرس|· Kataloga profilo
· 采集快照|· Data snapshot|· Captura de datos|· Instantané des données|· Снимок данных|· لقطة بيانات|· Datum-momentfoto
· 采集于|· Collected at|· Recopilado el|· Collecté le|· Собрано|· جُمع في|· Kolektita je
更新时间|Update time|Momento de actualización|Heure de mise à jour|Время обновления|وقت التحديث|Ĝisdatiga tempo
社交、节目、演出与商业|Social, shows, live events & business|Redes, programas, actuaciones y negocios|Réseaux, émissions, concerts et affaires|Соцсети, программы, выступления и бизнес|التواصل والبرامج والعروض والأعمال|Sociaj retoj, programoj, koncertoj kaj komerco
上榜歌曲按平台和歌曲标识计数，各平台的同名曲目分别计数。名次和涨跌来自原榜。QQ 音乐各榜收录公开结构化数据前 20 名。Apple Music 中国区榜单按北京时间采集日记录。|Charted songs are counted by platform and track ID. Same-title tracks on different platforms count separately. Rank and movement come from the original charts. QQ Music covers the top 20 structured public entries per chart. Apple Music China charts are dated by retrieval day in Beijing time.|Las canciones se cuentan por plataforma e ID de pista. Los títulos iguales de distintas plataformas se cuentan por separado. La posición y su cambio proceden de la lista original. QQ Music cubre las primeras 20 entradas públicas estructuradas de cada lista. Apple Music China usa la fecha de consulta en hora de Pekín.|Les titres sont comptés par plateforme et identifiant. Les titres identiques de plateformes différentes sont comptés séparément. Les rangs et variations viennent des classements d’origine. QQ Music couvre les 20 premières entrées publiques structurées par classement. Apple Music Chine utilise la date de collecte, heure de Pékin.|Песни считаются по платформе и идентификатору. Одноимённые песни на разных платформах считаются отдельно. Места и изменения взяты из исходных чартов. QQ Music охватывает первые 20 открытых структурированных позиций. Apple Music Китай использует дату сбора по пекинскому времени.|تُحسب الأغاني حسب المنصة ومعرف المسار، وتُحسب العناوين المتطابقة على منصات مختلفة منفصلة. المراكز وتغيراتها من التصنيف الأصلي. يغطي QQ Music أول 20 مركزًا من البيانات العامة المنظمة لكل تصنيف. يؤرخ Apple Music الصين البيانات بيوم الجلب بتوقيت بكين.|Kantoj estas kalkulataj laŭ platformo kaj traka identigilo. Samtitolaj trakoj en malsamaj platformoj estas apartaj. Rangoj kaj ŝanĝoj venas el la originaj furorlistoj. QQ Music kovras la unuajn 20 strukturitajn publikajn rikordojn de ĉiu listo. Apple Music en Ĉinio uzas la kolektodaton laŭ Pekina tempo.
各平台指数保留原值。曝光时间线固定覆盖过去 12 个月，按记录发生日期和出处分组。演出公示、实际举行与售票数据分别标注。|Platform indices keep their original values. The exposure timeline covers the past 12 months, grouped by event date and source. Announcements, completed events, and ticket sales are labeled separately.|Los índices conservan sus valores originales. La cronología abarca los últimos 12 meses y se agrupa por fecha y fuente. Los anuncios, eventos celebrados y ventas de entradas se etiquetan por separado.|Les indices gardent leurs valeurs d’origine. La chronologie couvre les 12 derniers mois, par date et source. Les annonces, événements tenus et ventes de billets sont distingués.|Индексы сохраняют исходные значения. Хронология охватывает последние 12 месяцев и группируется по дате и источнику. Анонсы, состоявшиеся события и продажи билетов отмечены отдельно.|تحافظ المؤشرات على قيمها الأصلية. يغطي الخط الزمني آخر 12 شهرًا ويُجمع حسب التاريخ والمصدر. تُميّز الإعلانات والفعاليات المقامة ومبيعات التذاكر منفصلة.|Indeksoj konservas siajn originajn valorojn. La templinio kovras 12 monatojn laŭ eventodato kaj fonto. Anoncoj, okazintaj eventoj kaj biletvendoj estas aparte markitaj.
官方艺人档案及公开的海外或全球观测独立展示，保留来源的统计范围。|Official profiles and public overseas or global observations are shown separately, with each source’s scope preserved.|Los perfiles oficiales y las observaciones públicas internacionales o globales se muestran por separado con su cobertura original.|Les profils officiels et données publiques étrangères ou mondiales sont séparés et conservent le périmètre de leur source.|Официальные профили и открытые зарубежные или мировые данные представлены отдельно с исходным охватом.|تظهر الملفات الرسمية والبيانات العامة الخارجية أو العالمية منفصلة مع الاحتفاظ بنطاق مصادرها.|Oficialaj profiloj kaj publikaj eksterlandaj aŭ tutmondaj observoj aperas aparte kun la origina fonta kovrado.
按北京时间筛选，支持最近 7、30 或 90 天。曲库是平台返回的作品范围。来源暂不可用时会显示最近一次有效快照及其时间。|Filter by Beijing time for the past 7, 30, or 90 days. Catalogs show works returned by the platform. When a source is unavailable, the latest valid snapshot and its time are shown.|Filtra por los últimos 7, 30 o 90 días en hora de Pekín. Los catálogos muestran las obras devueltas por la plataforma. Si una fuente no está disponible, se muestra su última captura válida y la fecha.|Filtrez selon l’heure de Pékin sur 7, 30 ou 90 jours. Les catalogues affichent les œuvres renvoyées. Si une source est indisponible, le dernier instantané valide et sa date sont affichés.|Фильтр по пекинскому времени за 7, 30 или 90 дней. Каталоги показывают работы, возвращённые платформой. При недоступности источника показан последний действительный снимок с временем.|يمكن اختيار آخر 7 أو 30 أو 90 يومًا بتوقيت بكين. تعرض الفهارس ما أرجعته المنصة. عند تعذر المصدر تظهر آخر لقطة صالحة مع وقتها.|Filtru laŭ Pekina tempo dum la lastaj 7, 30 aŭ 90 tagoj. Katalogoj montras verkojn liveritajn de la platformo. Se fonto ne disponeblas, aperas la lasta valida momentfoto kaj ĝia tempo.
  `);

  registerPatterns([
    [/^(\d+) 天$/u, ['$1 days', '$1 días', '$1 jours', '$1 дн.', '$1 يومًا', '$1 tagoj']],
    [/^(\d+) 个有记录的日期$/u, ['$1 recorded days', '$1 días registrados', '$1 jours renseignés', '$1 дн. с данными', '$1 أيام مسجلة', '$1 tagoj kun datumoj']],
    [/^(\d{4}-\d{2}-\d{2}) 至 (\d{4}-\d{2}-\d{2})$/u, ['$1 to $2', '$1 a $2', '$1 au $2', '$1 — $2', '$1 إلى $2', '$1 ĝis $2']],
    [/^第 (\d+) 名$/u, ['Rank $1', 'Posición $1', 'Rang $1', 'Место $1', 'المركز $1', 'Rango $1']],
    [/^标记 (\d+)$/u, ['Marker $1', 'Marcador $1', 'Marqueur $1', 'Отметка $1', 'العلامة $1', 'Markilo $1']],
    [/^活动标记 (\d+)，(.+)$/u, ['Event marker $1, $2', 'Marcador de evento $1, $2', 'Marqueur d’événement $1, $2', 'Отметка события $1, $2', 'علامة الفعالية $1، $2', 'Eventomarkilo $1, $2']],
    [/^查看趋势原始记录（(\d+)）$/u, ['View raw trend records ($1)', 'Ver registros originales ($1)', 'Voir les données brutes ($1)', 'Смотреть исходные записи ($1)', 'عرض سجلات الاتجاه الأصلية ($1)', 'Vidi originajn tendencajn rikordojn ($1)']],
    [/^查看时间窗内活动（(\d+)）$/u, ['View events in this period ($1)', 'Ver eventos del periodo ($1)', 'Voir les événements de la période ($1)', 'Смотреть события за период ($1)', 'عرض فعاليات الفترة ($1)', 'Vidi eventojn de la periodo ($1)']],
    [/^更多作品（([\p{Nd}.,\s]+)）$/u, ['More works ($1)', 'Más obras ($1)', 'Plus d’œuvres ($1)', 'Другие произведения ($1)', 'المزيد من الأعمال ($1)', 'Pliaj verkoj ($1)']],
    [/^音乐观测窗口 (\d{4}-\d{2}-\d{2}) 至 (\d{4}-\d{2}-\d{2})（北京时间）$/u, ['Music data period $1 to $2 (Beijing time)', 'Periodo musical del $1 al $2 (hora de Pekín)', 'Période musicale du $1 au $2 (heure de Pékin)', 'Музыкальные данные за $1 — $2 (пекинское время)', 'فترة بيانات الموسيقى من $1 إلى $2 (بتوقيت بكين)', 'Periodo de muzikaj datumoj de $1 ĝis $2 (Pekina tempo)']],
    [/^(\d{4}-\d{2}-\d{2}) 至 (\d{4}-\d{2}-\d{2}) · 已收录公开记录$/u, ['$1 to $2 · collected public records', '$1 a $2 · registros públicos recopilados', '$1 au $2 · données publiques collectées', '$1 — $2 · собранные открытые записи', '$1 إلى $2 · السجلات العامة المجمّعة', '$1 ĝis $2 · kolektitaj publikaj rikordoj']],
    [/^(\d{4}-\d{2}-\d{2}) 至 (\d{4}-\d{2}-\d{2}) · 中国内地已收录记录$/u, ['$1 to $2 · collected Mainland China records', '$1 a $2 · registros recopilados de China continental', '$1 au $2 · données collectées en Chine continentale', '$1 — $2 · записи материкового Китая', '$1 إلى $2 · سجلات البر الرئيسي للصين', '$1 ĝis $2 · kolektitaj rikordoj el kontinenta Ĉinio']],
    [/^(\d{4}-\d{2}-\d{2}) 至 (\d{4}-\d{2}-\d{2})（UTC） · (\d+) 个有数据的日期 · 共 ([\p{Nd}.,\s]+) 次$/u, ['$1 to $2 (UTC) · $3 recorded days · $4 total views', '$1 a $2 (UTC) · $3 días con datos · $4 visitas en total', '$1 au $2 (UTC) · $3 jours renseignés · $4 visites au total', '$1 — $2 (UTC) · $3 дн. с данными · $4 просмотров всего', '$1 إلى $2 (UTC) · $3 أيام فيها بيانات · $4 مشاهدة إجمالًا', '$1 ĝis $2 (UTC) · $3 tagoj kun datumoj · entute $4 vizitoj']],
    [/^本期有观测 (\d+) \/ (\d+) 张关联平台榜单$/u, ['$1 of $2 linked charts recorded in this period', '$1 de $2 listas vinculadas con datos en el periodo', '$1 classements documentés sur $2 associés dans la période', 'За период есть данные по $1 из $2 связанных чартов', 'توجد بيانات لـ $1 من $2 تصنيفًا مرتبطًا خلال الفترة', '$1 el $2 ligitaj furorlistoj registritaj en ĉi tiu periodo']],
    [/^其他地区或地区待核实 · (\d+) 条$/u, ['Other or unverified markets · $1 records', 'Otros mercados o por verificar · $1 registros', 'Autres marchés ou à vérifier · $1 enregistrements', 'Прочие или непроверенные регионы · $1 записей', 'مناطق أخرى أو قيد التحقق · $1 سجلًا', 'Aliaj aŭ nekontrolitaj merkatoj · $1 rikordoj']],
    [/^接下来 (\d+) 天$/u, ['Next $1 days', 'Próximos $1 días', '$1 prochains jours', 'Ближайшие $1 дн.', 'الأيام الـ $1 المقبلة', 'Venontaj $1 tagoj']],
    [/^关联作品 (.+)$/u, ['Related work: $1', 'Obra relacionada: $1', 'Œuvre associée : $1', 'Связанная работа: $1', 'عمل ذو صلة: $1', 'Rilata verko: $1']],
    [/^已取消关注(.+)$/u, ['Unfollowed $1', 'Ya no sigues a $1', '$1 n’est plus suivi', '$1 больше не отслеживается', 'أُلغيت متابعة $1', 'Vi ĉesis sekvi $1']],
    [/^已关注(.+)$/u, ['Now following $1', 'Ahora sigues a $1', 'Vous suivez $1', 'Вы отслеживаете $1', 'تتابع الآن $1', 'Vi nun sekvas $1']],
    [/^([\p{Nd}.,\s]+) 条$/u, ['$1 records', '$1 registros', '$1 enregistrements', '$1 зап.', '$1 سجلًا', '$1 rikordoj']],
    [/^([\p{Nd}.,\s]+) 首$/u, ['$1 songs', '$1 canciones', '$1 titres', '$1 песен', '$1 أغنية', '$1 kantoj']],
    [/^([\p{Nd}.,\s]+) 张$/u, ['$1 charts', '$1 listas', '$1 classements', '$1 чартов', '$1 تصنيفًا', '$1 furorlistoj']],
    [/^([+\-\p{Nd}.,\s]+) 次$/u, ['$1 times', '$1 veces', '$1 fois', '$1 раз', '$1 مرة', '$1 fojoj']],
    [/^([\p{Nd}.,\s]+) 人$/u, ['$1 people', '$1 personas', '$1 personnes', '$1 чел.', '$1 شخصًا', '$1 homoj']],
  ]);

  register(window.SHENGSHI_I18N_EXTRA);
  registerPatterns(window.SHENGSHI_I18N_EXTRA_PATTERNS);
})();
