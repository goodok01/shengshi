(() => {
  'use strict';

  // Values follow the interface's en, es, fr, ru, ar and eo locale order.
  const rows = `
市场总览|Mainland China market overview|Panorama del mercado de China continental|Vue du marché de Chine continentale|Обзор рынка материкового Китая|نظرة عامة على سوق البر الرئيسي الصيني|Superrigardo de la merkato de kontinenta Ĉinio
查看中国内地公开音乐榜单与上榜艺人。|Explore public music charts and charting artists in mainland China.|Consulta las listas musicales públicas de China continental y sus artistas.|Consultez les classements musicaux publics de Chine continentale et leurs artistes.|Открытые музыкальные чарты материкового Китая и их исполнители.|تصفّح قوائم الموسيقى العامة والفنانين المدرجين فيها في البر الرئيسي الصيني.|Esploru publikajn muzikajn furorlistojn kaj iliajn artistojn en kontinenta Ĉinio.
当前榜单概况|Current chart overview|Resumen de la lista actual|Aperçu du classement actuel|Обзор текущего чарта|نظرة عامة على القائمة الحالية|Superrigardo de la nuna furorlisto
榜单歌曲|Charting tracks|Canciones en listas|Titres classés|Треки в чартах|الأغاني المدرجة|Kantoj en furorlistoj
上榜艺人|Charting artists|Artistas en listas|Artistes classés|Исполнители в чартах|الفنانون المدرجون|Artistoj en furorlistoj
已接入榜单|Available charts|Listas disponibles|Classements disponibles|Доступные чарты|القوائم المتاحة|Disponeblaj furorlistoj
榜单覆盖|Chart coverage|Cobertura de las listas|Couverture des classements|Охват чартов|تغطية القوائم|Kovrado de furorlistoj
艺人覆盖|Artist coverage|Cobertura de artistas|Couverture des artistes|Охват исполнителей|تغطية الفنانين|Kovrado de artistoj
各原榜当前可用的歌曲条目|Tracks currently available from each source chart|Canciones disponibles de cada lista de origen|Titres actuellement disponibles par classement source|Треки, доступные в каждом исходном чарте|الأغاني المتاحة حاليًا من كل قائمة مصدر|Kantoj nun disponeblaj el ĉiu fonta furorlisto
当前收录榜单中的独立平台艺人|Distinct platform artists in the charts we cover|Artistas distintos por plataforma en las listas cubiertas|Artistes distincts par plateforme dans les classements couverts|Уникальные исполнители по платформам в доступных чартах|الفنانون المميزون حسب المنصة في القوائم المغطاة|Apartaj platformaj artistoj en la kovritaj furorlistoj
艺人表现维度|Artist performance data|Datos sobre el rendimiento de artistas|Données sur la performance des artistes|Данные о результатах исполнителя|بيانات أداء الفنانين|Datumoj pri artistaj rezultoj
查看每类数据的来源与收录范围|See the source and coverage of each data type|Consulta la fuente y cobertura de cada tipo de datos|Consultez la source et la couverture de chaque type de données|Источники и охват каждого вида данных|اطّلع على مصدر كل نوع من البيانات ونطاقه|Vidu la fonton kaj kovradon de ĉiu datumtipo
官方榜单与 QQ 完整播放日环比、周环比|Official charts and QQ changes in complete plays by day and week|Listas oficiales y variación diaria y semanal de reproducciones completas en QQ|Classements officiels et variations quotidiennes et hebdomadaires des écoutes complètes sur QQ|Официальные чарты и динамика полных прослушиваний QQ за день и неделю|القوائم الرسمية والتغيّر اليومي والأسبوعي في الاستماعات الكاملة على QQ|Oficialaj furorlistoj kaj ĉiutagaj kaj ĉiusemajnaj ŝanĝoj de kompletaj aŭskultoj en QQ
查看多维榜单|Explore charts|Explorar listas|Explorer les classements|Открыть чарты|استكشاف القوائم|Esplori furorlistojn
查看活动记录|View event records|Ver registros de eventos|Voir les événements recensés|Смотреть записи о событиях|عرض سجلات الأحداث|Vidi eventajn registrojn
进入数据来源|Open data sources|Abrir fuentes de datos|Ouvrir les sources de données|Открыть источники данных|فتح مصادر البيانات|Malfermi datumfontojn
查看公开数据来源和当前读取状态|See public sources and their current status|Consulta las fuentes públicas y su estado actual|Consultez les sources publiques et leur état actuel|Открытые источники и их текущий статус|عرض المصادر العامة وحالتها الحالية|Vidu publikajn fontojn kaj ilian nunan staton
组合条件生成歌曲榜或艺人榜，点击列标题切换排序。|Combine filters to rank tracks or artists. Select a column to sort.|Combina filtros para clasificar canciones o artistas. Selecciona una columna para ordenar.|Combinez des filtres pour classer les titres ou les artistes. Sélectionnez une colonne pour trier.|Объединяйте фильтры для рейтингов треков и исполнителей. Нажмите заголовок столбца для сортировки.|اجمع عوامل التصفية لترتيب الأغاني أو الفنانين. اختر عنوان عمود للفرز.|Kombinu filtrilojn por rangigi kantojn aŭ artistojn. Elektu kolumnan titolon por ordigi.
当前条件下没有上榜记录|No chart entries match these filters|No hay entradas en listas que coincidan con estos filtros|Aucun titre classé ne correspond à ces filtres|Нет записей в чартах по этим фильтрам|لا توجد إدخالات في القوائم تطابق هذه المرشحات|Neniuj furorlistaj eroj kongruas kun la filtriloj
可调整筛选，或通过艺人库查询平台曲库档案。|Adjust the filters or search platform profiles in the artist directory.|Ajusta los filtros o busca perfiles de plataforma en el directorio de artistas.|Modifiez les filtres ou cherchez les profils de plateforme dans l’annuaire des artistes.|Измените фильтры или найдите профиль платформы в каталоге исполнителей.|عدّل المرشحات أو ابحث عن ملفات المنصات في دليل الفنانين.|Ŝanĝu la filtrilojn aŭ serĉu platformajn profilojn en la artista katalogo.
最佳名次和上榜榜单数均按筛选结果计算。不同平台档案独立统计。|Best ranks and chart counts reflect the filtered results. Platform profiles are counted separately.|La mejor posición y el número de listas se calculan sobre los resultados filtrados. Los perfiles se cuentan por separado en cada plataforma.|La meilleure place et le nombre de classements dépendent des filtres. Les profils sont comptés séparément par plateforme.|Лучшие места и число чартов рассчитываются по отфильтрованным результатам. Профили разных платформ учитываются раздельно.|يُحتسب أفضل ترتيب وعدد القوائم من النتائج المصفّاة. تُحسب ملفات المنصات منفصلة.|Plej bonaj rangoj kaj nombroj de furorlistoj sekvas la filtritajn rezultojn. Platformaj profiloj estas kalkulataj aparte.
最佳原榜名次|Best source chart rank|Mejor posición original|Meilleure place au classement source|Лучшее место в исходном чарте|أفضل ترتيب في القائمة المصدر|Plej bona rango en la fonta furorlisto
上榜榜单数|Number of charts|Número de listas|Nombre de classements|Число чартов|عدد القوائم|Nombro de furorlistoj
上榜歌曲数|Charting track count|Canciones en listas|Nombre de titres classés|Число треков в чартах|عدد الأغاني المدرجة|Nombro de kantoj en furorlistoj
上榜记录|Chart placements|Posiciones en listas|Places dans les classements|Позиции в чартах|المراكز في القوائم|Rangoj en furorlistoj
原榜出处|Chart source|Fuente de la lista|Source du classement|Источник чарта|مصدر القائمة|Fonto de furorlisto
原榜|Source chart|Lista de origen|Classement source|Исходный чарт|القائمة المصدر|Fonta furorlisto
榜单对象|Chart entity type|Tipo de entrada|Type d’entrée|Тип записи в чарте|نوع الإدخال في القائمة|Tipo de furorlista ero
全部榜单|All charts|Todas las listas|Tous les classements|Все чарты|كل القوائم|Ĉiuj furorlistoj
全部平台|All platforms|Todas las plataformas|Toutes les plateformes|Все платформы|كل المنصات|Ĉiuj platformoj
全部曲风|All genres|Todos los géneros|Tous les genres|Все жанры|كل الأنماط|Ĉiuj ĝenroj
原榜未提供|Not provided by chart|Sin datos en la lista de origen|Non fourni par le classement source|Не указано в исходном чарте|غير متوفر في القائمة المصدر|Ne donita de la fonta furorlisto
全部发行时间|Any release date|Cualquier fecha de lanzamiento|Toutes les dates de sortie|Любая дата релиза|أي تاريخ إصدار|Ajna eldondato
近 30 天发行|Released in the last 30 days|Publicado en los últimos 30 días|Sorti au cours des 30 derniers jours|Выпущено за последние 30 дней|صدر في آخر 30 يومًا|Eldonita en la lastaj 30 tagoj
近 365 天发行|Released in the last 365 days|Publicado en los últimos 365 días|Sorti au cours des 365 derniers jours|Выпущено за последние 365 дней|صدر في آخر 365 يومًا|Eldonita en la lastaj 365 tagoj
未提供发行时间|Release date unavailable|Fecha de lanzamiento no disponible|Date de sortie indisponible|Дата релиза неизвестна|تاريخ الإصدار غير متوفر|Eldondato nedisponebla
查询结果表格|Results table|Tabla de resultados|Tableau des résultats|Таблица результатов|جدول النتائج|Rezulta tabelo
自定义艺人榜|Custom artist chart|Lista de artistas personalizada|Classement personnalisé des artistes|Пользовательский чарт исполнителей|قائمة مخصصة للفنانين|Propra artista ranglisto
自定义歌曲榜|Custom track chart|Lista de canciones personalizada|Classement personnalisé des titres|Пользовательский чарт треков|قائمة مخصصة للأغاني|Propra kanta ranglisto
序位|Position|Posición|Position|Позиция|المركز|Pozicio
排名|Rank|Puesto|Rang|Место|الترتيب|Rango
歌曲榜|Tracks|Canciones|Titres|Треки|الأغاني|Kantoj
艺人榜|Artists|Artistas|Artistes|Исполнители|الفنانون|Artistoj
歌曲与艺人|Track and artist|Canción y artista|Titre et artiste|Трек и исполнитель|الأغنية والفنان|Kanto kaj artisto
歌曲详情|Track details|Detalles de la canción|Détails du titre|Сведения о треке|تفاصيل الأغنية|Kantodetaloj
歌曲或艺人名称|Track or artist name|Nombre de canción o artista|Nom de titre ou d’artiste|Название трека или имя исполнителя|اسم الأغنية أو الفنان|Kanta titolo aŭ artista nomo
榜单来源|Chart source|Fuente de la lista|Source du classement|Источник чарта|مصدر القائمة|Fonto de furorlisto
查看原榜|Open source chart|Abrir lista de origen|Ouvrir le classement source|Открыть исходный чарт|فتح القائمة المصدر|Malfermi la fontan furorliston
查看榜单|View chart|Ver lista|Voir le classement|Смотреть чарт|عرض القائمة|Vidi furorliston
查看站内榜单|View chart here|Ver la lista aquí|Voir le classement ici|Смотреть чарт здесь|عرض القائمة هنا|Vidi la furorliston ĉi tie
本次可用数据来源|Available sources|Fuentes disponibles|Sources disponibles|Доступные источники|المصادر المتاحة|Disponeblaj fontoj
热门歌曲榜|Popular tracks chart|Lista de canciones populares|Classement des titres populaires|Чарт популярных треков|قائمة الأغاني الرائجة|Furorlisto de popularaj kantoj
最新歌曲榜|Latest tracks chart|Lista de canciones más recientes|Dernier classement des titres|Последний чарт треков|أحدث قائمة للأغاني|Plej nova kanta furorlisto
发行时间|Release date|Fecha de lanzamiento|Date de sortie|Дата релиза|تاريخ الإصدار|Eldondato
发行日期|Release date|Fecha de lanzamiento|Date de sortie|Дата релиза|تاريخ الإصدار|Eldondato
最近上榜作品发行日期|Latest charting release date|Fecha de lanzamiento más reciente en listas|Date de sortie du dernier titre classé|Дата последнего релиза в чартах|تاريخ إصدار أحدث عمل مدرج|Eldondato de la plej nova rangita verko
曲风|Genre|Género|Genre|Жанр|النمط الموسيقي|Ĝenro
关键词|Keyword|Palabra clave|Mot-clé|Ключевое слово|الكلمة المفتاحية|Ŝlosilvorto
完整播放日环比|Complete plays, day over day|Variación diaria de reproducciones completas|Évolution quotidienne des écoutes complètes|Полные прослушивания к предыдущему дню|التغيّر اليومي في الاستماعات الكاملة|Kompletaj aŭskultoj, taga ŝanĝo
完整播放周环比|Complete plays, week over week|Variación semanal de reproducciones completas|Évolution hebdomadaire des écoutes complètes|Полные прослушивания к предыдущей неделе|التغيّر الأسبوعي في الاستماعات الكاملة|Kompletaj aŭskultoj, semajna ŝanĝo
内地榜|Mainland China chart|Lista de China continental|Classement de Chine continentale|Чарт материкового Китая|قائمة البر الرئيسي الصيني|Furorlisto de kontinenta Ĉinio
飙升榜|Fast-rising tracks|Canciones en ascenso|Titres en forte progression|Быстро набирающие популярность треки|الأغاني الأسرع صعودًا|Rapide altiĝantaj kantoj
流行指数榜|Popularity index chart|Lista del índice de popularidad|Classement de l’indice de popularité|Чарт по индексу популярности|قائمة مؤشر الشعبية|Furorlisto laŭ populareca indekso
新歌榜|New releases chart|Lista de novedades|Classement des nouveautés|Чарт новых релизов|قائمة الإصدارات الجديدة|Furorlisto de novaj eldonoj
说唱榜|Rap chart|Lista de rap|Classement rap|Рэп-чарт|قائمة الراب|Repa furorlisto
抖音热歌榜|Douyin hits on QQ Music|Éxitos de Douyin en QQ Music|Hits Douyin sur QQ Music|Хиты Douyin в QQ Music|أغاني دوين الرائجة على QQ Music|Furoraĵoj de Douyin en QQ Music
QQ 音乐抖音热歌榜|QQ Music chart of Douyin hits|Lista de QQ Music con éxitos de Douyin|Classement QQ Music des hits Douyin|Чарт хитов Douyin в QQ Music|قائمة أغاني دوين الرائجة على QQ Music|QQ Music-furorlisto de kantoj el Douyin
参考公开市场信息选取抖音热门歌曲，按这些歌曲在 QQ 音乐内的播放热度排名。|Selects popular Douyin tracks using public market information and ranks them by listening popularity on QQ Music.|Selecciona canciones populares de Douyin con información pública y las clasifica según su popularidad en QQ Music.|Sélectionne des titres populaires sur Douyin à partir d’informations publiques et les classe selon leur popularité sur QQ Music.|Отбирает популярные треки Douyin по открытым данным и ранжирует их по популярности в QQ Music.|تختار القائمة أغاني دوين الرائجة من معلومات السوق العامة وترتّبها حسب شعبية الاستماع على QQ Music.|Elektas popularajn kantojn de Douyin laŭ publikaj informoj kaj rangigas ilin laŭ aŭskulta populareco en QQ Music.
网易云音乐热歌榜原页|NetEase Cloud Music popular tracks chart|Lista de canciones populares de NetEase Cloud Music|Classement des titres populaires de NetEase Cloud Music|Чарт популярных треков NetEase Cloud Music|قائمة الأغاني الرائجة على NetEase Cloud Music|Populara kanta furorlisto de NetEase Cloud Music
浏览指定名单，查看数据覆盖和已关联的平台资料。|Browse the artist roster, its data coverage, and linked platform profiles.|Explora el listado de artistas, su cobertura de datos y los perfiles vinculados.|Parcourez la liste d’artistes, la couverture des données et les profils associés.|Просматривайте список исполнителей, охват данных и связанные профили платформ.|تصفّح قائمة الفنانين وتغطية البيانات وملفات المنصات المرتبطة.|Foliumu la liston de artistoj, ĝian datumkovradon kaj ligitajn platformajn profilojn.
指定名单|Artist roster|Listado de artistas|Liste d’artistes|Список исполнителей|قائمة الفنانين|Listo de artistoj
指定名册|Artist roster|Listado de artistas|Liste d’artistes|Список исполнителей|قائمة الفنانين|Listo de artistoj
平台记录|Platform records|Registros de plataformas|Données des plateformes|Данные платформ|سجلات المنصات|Platformaj registroj
平台档案|Platform profile|Perfil de plataforma|Profil de plateforme|Профиль платформы|ملف المنصة|Platforma profilo
曲库档案|Catalog profile|Perfil de catálogo|Profil de catalogue|Профиль каталога|ملف الكتالوج|Kataloga profilo
艺人检索范围|Artist search scope|Ámbito de búsqueda de artistas|Périmètre de recherche d’artistes|Область поиска исполнителей|نطاق البحث عن الفنانين|Amplekso de artista serĉo
全部资料状态|All profile statuses|Todos los estados de perfil|Tous les états de profil|Все статусы профилей|كل حالات الملفات|Ĉiuj profilaj statoj
平台资料状态|Platform profile status|Estado del perfil de plataforma|État du profil de plateforme|Статус профиля платформы|حالة ملف المنصة|Stato de platforma profilo
艺人来源|Artist source|Fuente del artista|Source de l’artiste|Источник данных об исполнителе|مصدر بيانات الفنان|Fonto de artistaj datumoj
已关联平台|Platform linked|Plataforma vinculada|Plateforme associée|Платформа связана|منصة مرتبطة|Platformo ligita
平台资料待核实|Platform profile pending verification|Perfil pendiente de verificar|Profil de plateforme à vérifier|Профиль платформы ожидает проверки|ملف المنصة بانتظار التحقق|Platforma profilo atendas konfirmon
指定名单分页|Artist roster pagination|Paginación del listado de artistas|Pagination de la liste d’artistes|Страницы списка исполнителей|ترقيم صفحات قائمة الفنانين|Paĝigo de la artista listo
名单中没有匹配档案|No matching profile in the roster|No hay perfiles coincidentes en el listado|Aucun profil correspondant dans la liste|В списке нет подходящих профилей|لا يوجد ملف مطابق في القائمة|Neniu kongrua profilo en la listo
调整关键词，或到平台记录查找其他艺人。|Adjust the keyword or search platform records for other artists.|Cambia la palabra clave o busca otros artistas en los registros de plataformas.|Modifiez le mot-clé ou recherchez d’autres artistes dans les données des plateformes.|Уточните запрос или поищите других исполнителей в данных платформ.|عدّل الكلمة المفتاحية أو ابحث عن فنانين آخرين في سجلات المنصات.|Ŝanĝu la ŝlosilvorton aŭ serĉu aliajn artistojn en platformaj registroj.
搜索平台记录|Search platform records|Buscar registros de plataformas|Rechercher dans les données des plateformes|Искать в данных платформ|البحث في سجلات المنصات|Serĉi platformajn registrojn
没有匹配的平台档案|No matching platform profiles|No hay perfiles de plataforma coincidentes|Aucun profil de plateforme correspondant|Нет подходящих профилей платформ|لا توجد ملفات منصات مطابقة|Neniuj kongruaj platformaj profiloj
QQ 音乐结果来自已关联档案和收录榜单。可切换至全部平台继续查询。|QQ Music results come from linked profiles and covered charts. Select all platforms to broaden the search.|Los resultados de QQ Music proceden de perfiles vinculados y listas cubiertas. Selecciona todas las plataformas para ampliar la búsqueda.|Les résultats QQ Music proviennent de profils associés et de classements couverts. Sélectionnez toutes les plateformes pour élargir la recherche.|Результаты QQ Music основаны на связанных профилях и доступных чартах. Выберите все платформы для расширения поиска.|تأتي نتائج QQ Music من الملفات المرتبطة والقوائم المغطاة. اختر كل المنصات لتوسيع البحث.|Rezultoj de QQ Music devenas de ligitaj profiloj kaj kovritaj furorlistoj. Elektu ĉiujn platformojn por plivastigi la serĉon.
试试艺人使用的其他名称，或返回指定名单。|Try another name the artist uses or return to the roster.|Prueba otro nombre del artista o vuelve al listado.|Essayez un autre nom de l’artiste ou revenez à la liste.|Попробуйте другое имя исполнителя или вернитесь к списку.|جرّب اسمًا آخر يستخدمه الفنان أو عُد إلى القائمة.|Provu alian nomon de la artisto aŭ revenu al la listo.
覆盖状态暂未读取，艺人名单仍可查询。|Coverage status is unavailable. You can still search the artist roster.|No está disponible el estado de cobertura. Aún puedes buscar en el listado de artistas.|L’état de la couverture est indisponible. Vous pouvez toujours consulter la liste d’artistes.|Статус охвата недоступен. Поиск по списку исполнителей по-прежнему работает.|حالة التغطية غير متاحة. لا يزال بإمكانك البحث في قائمة الفنانين.|La stato de kovrado ne disponeblas. Vi ankoraŭ povas serĉi en la artista listo.
搜索姓名或别名|Search by name or alias|Buscar por nombre o alias|Rechercher par nom ou alias|Поиск по имени или псевдониму|البحث بالاسم أو الاسم المستعار|Serĉi laŭ nomo aŭ kaŝnomo
搜索艺人姓名或别名|Search artist names or aliases|Buscar nombres o alias de artistas|Rechercher des noms ou alias d’artistes|Искать имена и псевдонимы исполнителей|البحث بأسماء الفنانين أو الأسماء المستعارة|Serĉi nomojn aŭ kaŝnomojn de artistoj
没有找到匹配的艺人或歌曲。|No matching artist or track found.|No se encontró ningún artista o canción que coincida.|Aucun artiste ni titre correspondant.|Подходящих исполнителей или треков не найдено.|لم يُعثر على فنان أو أغنية مطابقة.|Neniu kongrua artisto aŭ kanto trovita.
优先查询指定名单，也可搜索平台艺人和榜单歌曲。|Search the roster, platform artists, and tracks listed in the charts.|Busca en el listado de artistas, los perfiles de plataformas y las canciones de las listas.|Recherchez dans la liste d’artistes, les profils de plateforme et les titres classés.|Ищите по списку исполнителей, профилям платформ и трекам в чартах.|ابحث في قائمة الفنانين وملفات المنصات والأغاني المدرجة.|Serĉu en la artista listo, platformaj profiloj kaj kantoj de furorlistoj.
当前收录榜单暂无上榜歌曲|No tracks in the charts we cover|Sin canciones en las listas cubiertas|Aucun titre dans les classements couverts|Нет треков в доступных чартах|لا توجد أغانٍ في القوائم المغطاة|Neniuj kantoj en la kovritaj furorlistoj
最佳排名|Best rank|Mejor posición|Meilleure place|Лучшее место|أفضل ترتيب|Plej bona rango
查看已关注的艺人。清单保存在当前浏览器。|See your followed artists. The list is saved in this browser.|Consulta tus artistas seguidos. La lista se guarda en este navegador.|Consultez les artistes suivis. La liste est enregistrée dans ce navigateur.|Просматривайте избранных исполнителей. Список сохранён в этом браузере.|اعرض الفنانين الذين تتابعهم. تُحفظ القائمة في هذا المتصفح.|Vidu la artistojn, kiujn vi sekvas. La listo estas konservita en ĉi tiu retumilo.
还没有关注的艺人|No followed artists yet|Aún no sigues a ningún artista|Vous ne suivez aucun artiste|Пока нет избранных исполнителей|لا تتابع أي فنان حتى الآن|Vi ankoraŭ sekvas neniun artiston
在艺人库点击星标，将艺人加入关注清单。|Select a star in the artist directory to follow an artist.|Selecciona una estrella en el directorio para seguir a un artista.|Sélectionnez une étoile dans l’annuaire pour suivre un artiste.|Нажмите звезду в каталоге, чтобы добавить исполнителя в избранное.|اختر النجمة في دليل الفنانين لمتابعة الفنان.|Elektu stelon en la artista katalogo por sekvi artiston.
浏览艺人库|Browse artist directory|Explorar el directorio de artistas|Parcourir l’annuaire des artistes|Открыть каталог исполнителей|تصفّح دليل الفنانين|Foliumi la artistan katalogon
前往艺人库|Open artist directory|Abrir el directorio de artistas|Ouvrir l’annuaire des artistes|Перейти в каталог исполнителей|فتح دليل الفنانين|Malfermi la artistan katalogon
正在检索 Apple Music 中国区曲库…|Searching the Apple Music mainland China catalog…|Buscando en el catálogo de Apple Music de China continental…|Recherche dans le catalogue Apple Music de Chine continentale…|Поиск в каталоге Apple Music материкового Китая…|جارٍ البحث في كتالوج Apple Music للبر الرئيسي الصيني…|Serĉado en la katalogo de Apple Music por kontinenta Ĉinio…
Apple Music 曲库暂时无法检索，已显示可用的艺人资料。|Apple Music search is temporarily unavailable. Available artist profiles are shown.|La búsqueda de Apple Music no está disponible temporalmente. Se muestran los perfiles de artistas disponibles.|La recherche Apple Music est indisponible temporairement. Les profils disponibles sont affichés.|Поиск Apple Music временно недоступен. Показаны доступные профили исполнителей.|البحث في Apple Music غير متاح مؤقتًا. تُعرض ملفات الفنانين المتاحة.|Serĉo en Apple Music estas provizore nedisponebla. Montriĝas disponeblaj artistaj profiloj.
Apple Music 曲库暂时无法检索。|Apple Music catalog search is temporarily unavailable.|La búsqueda del catálogo de Apple Music no está disponible temporalmente.|La recherche dans le catalogue Apple Music est temporairement indisponible.|Поиск по каталогу Apple Music временно недоступен.|البحث في كتالوج Apple Music غير متاح مؤقتًا.|Serĉo en la katalogo de Apple Music estas provizore nedisponebla.
名册数据覆盖|Roster data coverage|Cobertura de datos del listado|Couverture des données de la liste|Охват данных по списку исполнителей|تغطية بيانات قائمة الفنانين|Datumkovrado de la artista listo
纳入名册的艺人|Artists in the roster|Artistas en el listado|Artistes de la liste|Исполнители в списке|الفنانون في القائمة|Artistoj en la listo
已关联官方档案|Official profiles linked|Perfiles oficiales vinculados|Profils officiels associés|Официальные профили связаны|ملفات رسمية مرتبطة|Oficialaj profiloj ligitaj
已确认官方艺人标识的名册成员|Roster artists with a confirmed official profile ID|Artistas con identificador de perfil oficial confirmado|Artistes dont l’identifiant de profil officiel a été confirmé|Исполнители с подтверждённым идентификатором официального профиля|فنانو القائمة الذين تأكد معرّف ملفهم الرسمي|Artistoj kun konfirmita oficiala profilidentigilo
候选待确认|Candidates pending verification|Candidatos pendientes de verificar|Profils candidats à vérifier|Кандидаты ожидают подтверждения|مرشحون بانتظار التحقق|Kandidatoj atendas konfirmon
已取得候选档案、仍待核对身份|Candidate profiles found, identity verification pending|Se encontraron perfiles candidatos. Falta verificar la identidad.|Profils candidats trouvés. Identité à vérifier.|Найдены возможные профили. Личность требует проверки.|عُثر على ملفات مرشحة. التحقق من الهوية معلّق.|Kandidataj profiloj trovitaj. Identeco ankoraŭ kontrolendas.
已有数据|Data available|Datos disponibles|Données disponibles|Данные доступны|بيانات متاحة|Datumoj disponeblaj
已有作品快照或已取数的艺人|Artists with a catalog snapshot or fetched data|Artistas con una instantánea de catálogo o datos recuperados|Artistes avec un instantané du catalogue ou des données récupérées|Исполнители со снимком каталога или полученными данными|الفنانون الذين تتوفر لهم لقطة كتالوج أو بيانات مسترجعة|Artistoj kun kataloga momentkopio aŭ prenitaj datumoj
可在线查询|Online lookup available|Consulta en línea disponible|Recherche en ligne disponible|Доступен онлайн-поиск|البحث عبر الإنترنت متاح|Reta serĉo disponebla
具备在线查询条件的名册成员|Roster artists available for online lookup|Artistas del listado consultables en línea|Artistes de la liste consultables en ligne|Исполнители из списка, доступные для онлайн-поиска|فنانو القائمة الذين يمكن البحث عنهم عبر الإنترنت|Artistoj en la listo serĉeblaj rete
已存快照|Stored snapshots|Instantáneas guardadas|Instantanés enregistrés|Сохранённые снимки|لقطات محفوظة|Konservitaj momentkopioj
服务端已保存真实资料的艺人|Artists with verified data stored on the server|Artistas con datos verificados guardados en el servidor|Artistes dont les données vérifiées sont sur le serveur|Исполнители с проверенными данными на сервере|الفنانون الذين حُفظت بياناتهم المتحققة على الخادم|Artistoj kun kontrolitaj datumoj konservitaj en la servilo
读取中|Loading|Cargando|Chargement|Загрузка|جارٍ التحميل|Ŝargado
正在读取名册覆盖情况…|Loading roster coverage…|Cargando la cobertura del listado…|Chargement de la couverture de la liste…|Загрузка сведений об охвате списка…|جارٍ تحميل بيانات تغطية القائمة…|Ŝargado de la kovrado de la listo…
快照库当前不可用|Snapshot store is currently unavailable|El almacén de instantáneas no está disponible|La base d’instantanés est indisponible|Хранилище снимков сейчас недоступно|مخزن اللقطات غير متاح حاليًا|La deponejo de momentkopioj nun ne disponeblas
平台候选档案|Candidate platform profiles|Perfiles de plataforma candidatos|Profils candidats des plateformes|Возможные профили платформ|ملفات منصات مرشحة|Kandidataj platformaj profiloj
候选可单独查询。档案仍需通过平台资料核对身份。|Open candidates individually. Verify their identity against the platform profile.|Consulta cada candidato por separado. Verifica su identidad con el perfil de plataforma.|Consultez chaque candidat séparément. Vérifiez son identité à l’aide du profil de plateforme.|Открывайте кандидатов отдельно. Сверяйте личность с профилем платформы.|افتح كل مرشح على حدة. تحقّق من هويته بالرجوع إلى ملف المنصة.|Malfermu kandidatojn aparte. Kontrolu ilian identecon laŭ la platforma profilo.
查看官方档案|View official profile|Ver perfil oficial|Voir le profil officiel|Открыть официальный профиль|عرض الملف الرسمي|Vidi oficialan profilon
站内查询|Look up here|Consultar aquí|Consulter ici|Искать здесь|البحث هنا|Serĉi ĉi tie
重试查询|Retry lookup|Reintentar consulta|Relancer la recherche|Повторить поиск|إعادة البحث|Reprovi la serĉon
正在查询候选档案|Looking up candidate profiles|Buscando perfiles candidatos|Recherche de profils candidats|Поиск возможных профилей|جارٍ البحث عن ملفات مرشحة|Serĉado de kandidataj profiloj
等待查询候选档案|Waiting to look up candidates|Consulta de candidatos pendiente|Recherche de candidats en attente|Ожидается поиск кандидатов|بانتظار البحث عن المرشحين|Atendado de kandidata serĉo
本次查询|Current lookup|Consulta actual|Recherche actuelle|Текущий поиск|البحث الحالي|Nuna serĉo
缓存查询结果|Cached lookup results|Resultados en caché|Résultats en cache|Кэшированные результаты|نتائج بحث مخزّنة مؤقتًا|Kaŝmemoraj serĉrezultoj
历史查询快照|Past lookup snapshot|Instantánea de una consulta anterior|Instantané d’une recherche précédente|Снимок предыдущего поиска|لقطة بحث سابق|Momentkopio de antaŭa serĉo
此前查询结果|Previous lookup results|Resultados de la consulta anterior|Résultats de la recherche précédente|Предыдущие результаты поиска|نتائج البحث السابق|Antaŭaj serĉrezultoj
查询完成|Lookup complete|Consulta completada|Recherche terminée|Поиск завершён|اكتمل البحث|Serĉo finita
待查询|Lookup pending|Consulta pendiente|Recherche en attente|Ожидает поиска|بانتظار البحث|Atendanta serĉo
本次没有匹配档案|No matching profiles found|No se encontraron perfiles coincidentes|Aucun profil correspondant|Подходящих профилей не найдено|لم يُعثر على ملفات مطابقة|Neniuj kongruaj profiloj trovitaj
本次未取得候选档案|No candidate profiles retrieved|No se obtuvieron perfiles candidatos|Aucun profil candidat récupéré|Возможные профили не получены|لم يُسترجع أي ملف مرشح|Neniuj kandidataj profiloj prenitaj
候选档案暂时无法查询|Candidate lookup is temporarily unavailable|La búsqueda de candidatos no está disponible temporalmente|La recherche de candidats est temporairement indisponible|Поиск кандидатов временно недоступен|البحث عن الملفات المرشحة غير متاح مؤقتًا|Serĉo pri kandidataj profiloj estas provizore nedisponebla
候选档案无法核验|Candidate profiles could not be verified|No se pudieron verificar los perfiles candidatos|Impossible de vérifier les profils candidats|Не удалось проверить возможные профили|تعذّر التحقق من الملفات المرشحة|Ne eblis konfirmi la kandidatajn profilojn
候选档案查询待配置|Candidate lookup needs setup|La búsqueda de candidatos requiere configuración|La recherche de candidats doit être configurée|Поиск кандидатов требует настройки|البحث عن المرشحين يحتاج إلى إعداد|Serĉo pri kandidatoj bezonas agordon
已取得候选档案|Candidate profiles found|Perfiles candidatos encontrados|Profils candidats trouvés|Возможные профили найдены|عُثر على ملفات مرشحة|Kandidataj profiloj trovitaj
暂无候选档案|No candidate profiles yet|Aún no hay perfiles candidatos|Aucun profil candidat pour le moment|Пока нет возможных профилей|لا توجد ملفات مرشحة بعد|Ankoraŭ neniuj kandidataj profiloj
`.trim();

  const otherRows = `
节目与商业动态|Shows and commercial activity|Programas y actividad comercial|Émissions et activités commerciales|Программы и коммерческая активность|البرامج والأنشطة التجارية|Elsendoj kaj komercaj agadoj
按艺人、日期和类别查找节目、演出及品牌合作记录。|Find shows, performances, and brand partnerships by artist, date, or category.|Busca programas, actuaciones y colaboraciones de marca por artista, fecha o categoría.|Trouvez émissions, concerts et partenariats de marque par artiste, date ou catégorie.|Ищите передачи, выступления и партнёрства с брендами по исполнителю, дате или категории.|ابحث عن البرامج والعروض والشراكات مع العلامات التجارية حسب الفنان أو التاريخ أو الفئة.|Trovu elsendojn, prezentojn kaj markajn partnerecojn laŭ artisto, dato aŭ kategorio.
正在读取公开节目与活动资料…|Loading public show and event records…|Cargando registros públicos de programas y eventos…|Chargement des données publiques sur les émissions et événements…|Загрузка открытых данных о программах и событиях…|جارٍ تحميل السجلات العامة للبرامج والأحداث…|Ŝargado de publikaj registroj pri elsendoj kaj eventoj…
已更新可用数据。各记录附可核查来源。|Available data updated. Each record includes a source for verification.|Datos disponibles actualizados. Cada registro incluye una fuente verificable.|Les données disponibles ont été actualisées. Chaque entrée indique une source vérifiable.|Доступные данные обновлены. Каждая запись содержит проверяемый источник.|حُدّثت البيانات المتاحة. يتضمن كل سجل مصدرًا يمكن التحقق منه.|La disponeblaj datumoj estas ĝisdatigitaj. Ĉiu registro enhavas kontroleblan fonton.
暂时未能读取最新数据，显示已有记录。|The latest data could not be loaded. Showing existing records.|No se pudieron cargar los datos más recientes. Se muestran los registros existentes.|Impossible de charger les données récentes. Affichage des données déjà disponibles.|Не удалось загрузить свежие данные. Показаны имеющиеся записи.|تعذّر تحميل أحدث البيانات. تُعرض السجلات المتاحة.|Ne eblis ŝargi la plej novajn datumojn. Montriĝas ekzistantaj registroj.
刷新记录|Refresh records|Actualizar registros|Actualiser les entrées|Обновить записи|تحديث السجلات|Aktualigi registrojn
艺人活动记录|Artist activity records|Registros de actividad de artistas|Activités recensées des artistes|Записи об активности исполнителей|سجلات أنشطة الفنانين|Registroj pri artistaj agadoj
看节目、演出、品牌、社交、媒体和发行的已收录记录。|See recorded shows, performances, brand partnerships, social posts, media coverage, and releases.|Consulta los registros de programas, actuaciones, colaboraciones de marca, redes sociales, prensa y lanzamientos.|Consultez les émissions, concerts, partenariats, publications sociales, articles et sorties recensés.|Просматривайте записи о программах, выступлениях, партнёрствах, публикациях, прессе и релизах.|اعرض السجلات المتاحة للبرامج والعروض والشراكات والمنشورات الاجتماعية والتغطية الإعلامية والإصدارات.|Vidu registritajn elsendojn, prezentojn, markajn partnerecojn, sociajn afiŝojn, amaskomunikilajn raportojn kaj eldonojn.
节目露出|Show appearance|Aparición en un programa|Passage dans une émission|Появление в программе|ظهور في برنامج|Apero en elsendo
现场演出|Live performance|Actuación en directo|Concert ou prestation|Живое выступление|عرض حي|Viva prezentado
代言广告|Endorsement or ad|Patrocinio o anuncio|Contrat d’ambassadeur ou publicité|Рекламное сотрудничество|سفارة للعلامة أو إعلان|Marka ambasadoreco aŭ reklamo
品牌合作|Brand partnerships|Colaboraciones de marca|Partenariats de marque|Сотрудничество с брендами|الشراكات مع العلامات التجارية|Markaj partnerecoj
社交动态|Social posts|Publicaciones en redes|Publications sur les réseaux|Публикации в соцсетях|المنشورات الاجتماعية|Sociretaj afiŝoj
媒体报道|Media coverage|Cobertura mediática|Couverture médiatique|Освещение в СМИ|التغطية الإعلامية|Amaskomunikila raportado
音乐发行|Music release|Lanzamiento musical|Sortie musicale|Музыкальный релиз|إصدار موسيقي|Muzika eldono
已播出|Aired|Emitido|Diffusé|Вышло в эфир|بُثّ|Elsendita
已举行|Held|Celebrado|A eu lieu|Состоялось|أُقيم|Okazinta
已公告|Announced|Anunciado|Annoncé|Анонсировано|أُعلن|Anoncita
已排期|Scheduled|Programado|Programmé|Запланировано|مجدول|Planita
已取消|Cancelled|Cancelado|Annulé|Отменено|أُلغي|Nuligita
已披露|Disclosed|Divulgado|Rendu public|Обнародовано|أُفصح عنه|Malkaŝita
公开来源|Public source|Fuente pública|Source publique|Открытый источник|مصدر عام|Publika fonto
记录条数|Record count|Número de registros|Nombre d’entrées|Число записей|عدد السجلات|Nombro de registroj
记录总数|Total records|Total de registros|Total des entrées|Всего записей|إجمالي السجلات|Entute registroj
艺人已收录记录榜|Artist event record ranking|Clasificación por registros de artistas|Classement des artistes par événements recensés|Рейтинг исполнителей по числу записей|ترتيب الفنانين حسب السجلات|Ranglisto de artistoj laŭ eventaj registroj
开始日期需早于或等于结束日期。|The start date must be on or before the end date.|La fecha de inicio debe ser anterior o igual a la de fin.|La date de début doit précéder ou coïncider avec la date de fin.|Дата начала должна быть не позднее даты окончания.|يجب أن يكون تاريخ البدء في يوم الانتهاء أو قبله.|La komenca dato devas esti antaŭ aŭ en la fina dato.
没有符合当前条件的记录。|No records match these filters.|No hay registros que coincidan con estos filtros.|Aucune entrée ne correspond à ces filtres.|Нет записей по выбранным фильтрам.|لا توجد سجلات تطابق هذه المرشحات.|Neniuj registroj kongruas kun la filtriloj.
活动记录将在收录公开来源后展示。|Event records appear once their public sources are cataloged.|Los registros de eventos aparecen cuando se incorporan sus fuentes públicas.|Les événements apparaissent lorsque leurs sources publiques sont cataloguées.|Записи о событиях появятся после добавления открытых источников.|تظهر سجلات الأحداث بعد إدراج مصادرها العامة.|Eventaj registroj aperos post katalogado de iliaj publikaj fontoj.
活动或艺人|Event or artist|Evento o artista|Événement ou artiste|Событие или исполнитель|الحدث أو الفنان|Evento aŭ artisto
输入艺人或活动名|Enter an artist or event name|Introduce un nombre de artista o evento|Saisissez un nom d’artiste ou d’événement|Введите имя исполнителя или название события|أدخل اسم الفنان أو الحدث|Enigu nomon de artisto aŭ evento
记录类型|Record type|Tipo de registro|Type d’entrée|Тип записи|نوع السجل|Tipo de registro
全部类型|All types|Todos los tipos|Tous les types|Все типы|كل الأنواع|Ĉiuj tipoj
开始日期|Start date|Fecha de inicio|Date de début|Дата начала|تاريخ البدء|Komenca dato
结束日期|End date|Fecha de fin|Date de fin|Дата окончания|تاريخ الانتهاء|Fina dato
明细日期排序|Date order|Orden por fecha|Ordre par date|Порядок по дате|الترتيب حسب التاريخ|Ordigo laŭ dato
最新在前|Newest first|Más recientes primero|Plus récents d’abord|Сначала новые|الأحدث أولًا|Plej novaj unue
最早在前|Oldest first|Más antiguos primero|Plus anciens d’abord|Сначала старые|الأقدم أولًا|Plej malnovaj unue
清空筛选|Clear filters|Quitar filtros|Effacer les filtres|Сбросить фильтры|مسح المرشحات|Forigi filtrilojn
活动呈现方式|Event view|Vista de eventos|Vue des événements|Вид событий|عرض الأحداث|Vidaĵo de eventoj
记录明细|Record details|Detalles de los registros|Détail des entrées|Подробности записей|تفاصيل السجلات|Detaloj de registroj
艺人记录榜|Artist record ranking|Clasificación por registros de artistas|Classement des artistes par entrées|Рейтинг исполнителей по записям|ترتيب الفنانين حسب السجلات|Ranglisto de artistoj laŭ registroj
计数仅包括当前筛选下的已收录记录。|Counts include the recorded events that match the current filters.|Los recuentos incluyen los eventos registrados que coinciden con los filtros actuales.|Le décompte inclut les événements recensés qui correspondent aux filtres.|Подсчитаны записи о событиях, соответствующие текущим фильтрам.|تتضمن الأعداد الأحداث المسجلة التي تطابق المرشحات الحالية.|La nombroj inkluzivas registritajn eventojn, kiuj kongruas kun la nunaj filtriloj.
每项活动可通过来源链接核查。|Use the source link to verify any event.|Usa el enlace de origen para verificar cada evento.|Utilisez le lien de la source pour vérifier chaque événement.|Проверяйте каждое событие по ссылке на источник.|استخدم رابط المصدر للتحقق من أي حدث.|Uzu la fontligilon por kontroli ĉiun eventon.
艺人活动|Artist activity|Actividad de artistas|Activités de l’artiste|Активность исполнителя|أنشطة الفنان|Agadoj de artisto
已收录的公开记录。|Public records currently covered.|Registros públicos disponibles.|Entrées publiques recensées.|Учтённые открытые записи.|السجلات العامة المدرجة.|Registritaj publikaj datumoj.
活动记录|Event records|Registros de eventos|Événements recensés|Записи о событиях|سجلات الأحداث|Eventaj registroj
暂无已收录的活动记录。|No event records are available yet.|Aún no hay registros de eventos.|Aucune entrée d’événement pour le moment.|Записей о событиях пока нет.|لا توجد سجلات أحداث بعد.|Ankoraŭ neniuj eventaj registroj disponeblas.
数据来源状态|Data source status|Estado de las fuentes de datos|État des sources de données|Статус источников данных|حالة مصادر البيانات|Stato de datumfontoj
查看各平台的读取状态和官方入口。|See platform source status and official links.|Consulta el estado de las fuentes y los enlaces oficiales.|Consultez l’état des sources et les liens officiels des plateformes.|Проверяйте состояние источников и официальные ссылки платформ.|اطّلع على حالة المصادر وروابط المنصات الرسمية.|Vidu la staton de la fontoj kaj la oficialajn ligilojn de la platformoj.
刷新状态|Refresh status|Actualizar estado|Actualiser l’état|Обновить статус|تحديث الحالة|Aktualigi la staton
正在读取…|Loading…|Cargando…|Chargement…|Загрузка…|جارٍ التحميل…|Ŝargado…
正在读取数据来源…|Loading data sources…|Cargando fuentes de datos…|Chargement des sources de données…|Загрузка источников данных…|جارٍ تحميل مصادر البيانات…|Ŝargado de datumfontoj…
暂无可显示的数据来源。|No data sources are available to display.|No hay fuentes de datos para mostrar.|Aucune source de données à afficher.|Нет источников данных для отображения.|لا توجد مصادر بيانات يمكن عرضها.|Neniuj datumfontoj disponeblas por montri.
暂时无法读取来源状态，请刷新重试。|Source status is temporarily unavailable. Refresh to retry.|El estado de las fuentes no está disponible temporalmente. Actualiza para reintentar.|L’état des sources est temporairement indisponible. Actualisez pour réessayer.|Статус источников временно недоступен. Обновите, чтобы повторить попытку.|حالة المصادر غير متاحة مؤقتًا. حدّث لإعادة المحاولة.|La stato de la fontoj estas provizore nedisponebla. Aktualigu por reprovi.
官方入口|Official site|Sitio oficial|Site officiel|Официальный сайт|الموقع الرسمي|Oficiala retejo
来源说明|Source documentation|Documentación de la fuente|Documentation de la source|Документация источника|وثائق المصدر|Dokumentaro de la fonto
监测记录|Source checks|Comprobaciones de la fuente|Vérifications de la source|Проверки источника|عمليات التحقق من المصدر|Kontroloj de la fonto
本次读取|Fetched this session|Obtenido en esta sesión|Récupéré dans cette session|Получено в этом сеансе|استُرجع في هذه الجلسة|Prenita en ĉi tiu sesio
缓存数据|Cached data|Datos en caché|Données en cache|Кэшированные данные|بيانات مخزّنة مؤقتًا|Kaŝmemoraj datumoj
已配置|Configured|Configurado|Configuré|Настроено|تم الإعداد|Agordita
可查询|Available|Disponible|Disponible|Доступно|متاح|Disponebla
部分更新|Partially updated|Actualización parcial|Mise à jour partielle|Частично обновлено|تحديث جزئي|Parte ĝisdatigita
已核验|Verified|Verificado|Vérifié|Проверено|تم التحقق|Kontrolita
存档快照|Archived snapshot|Instantánea archivada|Instantané archivé|Архивный снимок|لقطة مؤرشفة|Arkivita momentkopio
较早数据|Older data|Datos anteriores|Données plus anciennes|Более ранние данные|بيانات أقدم|Pli malnovaj datumoj
待配置|Setup required|Requiere configuración|Configuration requise|Требуется настройка|يتطلب الإعداد|Agordo bezonata
配置待核对|Check configuration|Revisar configuración|Vérifier la configuration|Проверьте настройки|تحقّق من الإعدادات|Kontrolu la agordon
暂不可用|Temporarily unavailable|No disponible temporalmente|Temporairement indisponible|Временно недоступно|غير متاح مؤقتًا|Provizore nedisponebla
查无结果|No results|Sin resultados|Aucun résultat|Нет результатов|لا توجد نتائج|Neniuj rezultoj
待核实|Verification pending|Pendiente de verificación|Vérification en attente|Ожидает проверки|بانتظار التحقق|Atendas kontrolon
数据读取于|Data fetched|Datos obtenidos el|Données récupérées le|Данные получены|استُرجعت البيانات في|Datumoj prenitaj je
检查于|Checked|Comprobado el|Vérifié le|Проверено|جرى التحقق في|Kontrolita je
读取于|Fetched|Obtenido el|Récupéré le|Получено|استُرجع في|Prenita je
获取于|Fetched|Obtenido el|Récupéré le|Получено|استُرجع في|Prenita je
核验于|Verified|Verificado el|Vérifié le|Проверено|تم التحقق في|Kontrolita je
查询于|Looked up|Consultado el|Recherché le|Запрошено|تم البحث في|Serĉita je
最近刷新|Last refresh|Última actualización|Dernière actualisation|Последнее обновление|آخر تحديث|Lasta aktualigo
北京时间|Beijing time|Hora de Pekín|Heure de Pékin|Пекинское время|توقيت بكين|Pekina tempo
（北京时间）|(Beijing time)|(hora de Pekín)|(heure de Pékin)|(пекинское время)|(توقيت بكين)|(pekina tempo)
时间未知|Time unknown|Hora desconocida|Heure inconnue|Время неизвестно|الوقت غير معروف|Tempo nekonata
更新方式与北京时间|Refresh method and Beijing time|Método de actualización y hora de Pekín|Mode d’actualisation et heure de Pékin|Способ обновления и пекинское время|طريقة التحديث وتوقيت بكين|Aktualiga metodo kaj pekina tempo
官方来源|Official source|Fuente oficial|Source officielle|Официальный источник|مصدر رسمي|Oficiala fonto
采集快照|Captured snapshot|Instantánea de datos|Instantané des données|Снимок данных|لقطة بيانات|Datuma momentkopio
节目查询|Show lookup|Buscar programas|Recherche d’émissions|Поиск программ|البحث عن البرامج|Serĉo de elsendoj
查询节目名称、首播信息及来源。|Find show titles, premiere details, and sources.|Busca títulos de programas, estrenos y fuentes.|Trouvez les titres d’émissions, les premières diffusions et leurs sources.|Ищите названия программ, сведения о премьерах и источники.|ابحث عن عناوين البرامج وتفاصيل العرض الأول والمصادر.|Trovu titolojn de elsendoj, premierajn detalojn kaj fontojn.
节目名称|Show title|Título del programa|Titre de l’émission|Название программы|عنوان البرنامج|Titolo de elsendo
例如 走马上任|For example, 走马上任|P. ej., 走马上任|Par exemple, 走马上任|Например, 走马上任|مثلًا، 走马上任|Ekzemple, 走马上任
查询|Search|Buscar|Rechercher|Поиск|بحث|Serĉi
正在查询节目…|Searching shows…|Buscando programas…|Recherche d’émissions…|Поиск программ…|جارٍ البحث عن البرامج…|Serĉado de elsendoj…
暂时无法查询节目，请稍后重试。|Show lookup is temporarily unavailable. Try again later.|La búsqueda de programas no está disponible temporalmente. Inténtalo más tarde.|La recherche d’émissions est temporairement indisponible. Réessayez plus tard.|Поиск программ временно недоступен. Повторите попытку позже.|البحث عن البرامج غير متاح مؤقتًا. حاول مرة أخرى لاحقًا.|Serĉo de elsendoj estas provizore nedisponebla. Reprovu poste.
输入片名、综艺名称或别名。|Enter a film title, variety show title, or alias.|Introduce el título o nombre alternativo de una película o un programa.|Saisissez un titre ou un alias de film ou d’émission.|Введите название фильма, программы или альтернативное название.|أدخل عنوان فيلم أو برنامج منوعات أو اسمًا بديلًا.|Enigu titolon aŭ kromtitolon de filmo aŭ varieta elsendo.
当前数据来源没有找到匹配节目。|No matching shows in the current data source.|No hay programas que coincidan en la fuente de datos actual.|Aucune émission correspondante dans la source actuelle.|В текущем источнике нет подходящих программ.|لا توجد برامج مطابقة في مصدر البيانات الحالي.|Neniuj kongruaj elsendoj en la nuna datumfonto.
首播|Premiere|Estreno|Première diffusion|Премьера|العرض الأول|Premiero
别名|Aliases|Nombres alternativos|Alias|Другие названия|الأسماء البديلة|Kromnomoj
播出中|Airing|En emisión|En cours de diffusion|В эфире|يُعرض الآن|Elsendata
已完结|Ended|Finalizado|Terminé|Завершено|انتهى|Finita
开发中|In development|En desarrollo|En développement|В разработке|قيد التطوير|En disvolvado
待定|To be confirmed|Por confirmar|À confirmer|Уточняется|بانتظار التأكيد|Konfirmota
待播|Upcoming|Próximamente|À venir|Скоро в эфире|سيُعرض لاحقًا|Baldaŭ elsendota
已公布|Announced|Anunciado|Annoncé|Анонсировано|أُعلن|Anoncita
已上线|Released|Publicado|Sorti|Выпущено|صدر|Eldonita
剧集|Series|Serie|Série|Сериал|مسلسل|Serio
综艺|Variety|Variedades|Variétés|Развлекательное шоу|منوعات|Varieta programo
真人秀|Reality show|Telerrealidad|Téléréalité|Реалити-шоу|برنامج واقع|Realeca programo
纪录片|Documentary|Documental|Documentaire|Документальная программа|وثائقي|Dokumenta filmo
动画|Animation|Animación|Animation|Анимация|رسوم متحركة|Animacio
访谈|Interview|Entrevista|Entretien|Интервью|مقابلة|Intervjuo
查看官方页|Open official page|Abrir página oficial|Ouvrir la page officielle|Открыть официальную страницу|فتح الصفحة الرسمية|Malfermi la oficialan paĝon
查看节目来源|View show source|Ver la fuente del programa|Voir la source de l’émission|Посмотреть источник программы|عرض مصدر البرنامج|Vidi la fonton de la elsendo
已知排期|Known schedules|Programación conocida|Programmation connue|Известное расписание|المواعيد المعروفة|Konata programhoraro
查看资料库收录的播出计划。实际播出与参演信息以播出平台为准。|Browse listed schedules. Check the broadcaster for actual airtimes and appearances.|Consulta la programación registrada. Confirma la emisión y las participaciones con la plataforma emisora.|Consultez la programmation recensée. Vérifiez les horaires et les participations auprès du diffuseur.|Просмотрите опубликованное расписание. Фактическое время эфира и участников уточняйте у вещателя.|تصفّح المواعيد المدرجة. راجع جهة البث للتحقق من المواعيد الفعلية والمشاركين.|Foliumu registritajn horarojn. Kontrolu ĉe la elsendanto pri realaj horoj kaj partoprenantoj.
刷新排期|Refresh schedule|Actualizar programación|Actualiser la programmation|Обновить расписание|تحديث المواعيد|Aktualigi la horaron
排期日期|Scheduled date|Fecha programada|Date prévue|Дата по расписанию|التاريخ المجدول|Planita dato
全部日期|All dates|Todas las fechas|Toutes les dates|Все даты|كل التواريخ|Ĉiuj datoj
播出平台|Broadcaster|Plataforma emisora|Diffuseur|Вещатель|جهة البث|Elsendanto
正在读取已知排期…|Loading known schedules…|Cargando la programación conocida…|Chargement de la programmation connue…|Загрузка известного расписания…|جارٍ تحميل المواعيد المعروفة…|Ŝargado de konataj horaroj…
暂时无法读取排期，请刷新重试。|The schedule is temporarily unavailable. Refresh to retry.|La programación no está disponible temporalmente. Actualiza para reintentar.|La programmation est temporairement indisponible. Actualisez pour réessayer.|Расписание временно недоступно. Обновите, чтобы повторить попытку.|المواعيد غير متاحة مؤقتًا. حدّث لإعادة المحاولة.|La horaro estas provizore nedisponebla. Aktualigu por reprovi.
当前资料库没有可展示的排期。|No schedule information is available in this catalog.|El catálogo no tiene programación disponible.|Aucune programmation disponible dans ce catalogue.|В этом каталоге нет данных о расписании.|لا تتوفر مواعيد في هذا الكتالوج.|Neniuj horaraj informoj disponeblas en ĉi tiu katalogo.
节目已知排期表|Known broadcast schedule|Tabla de programación conocida|Tableau de la programmation connue|Таблица известного расписания|جدول مواعيد البث المعروفة|Tabelo de konataj elsendohoraroj
节目 / 剧集|Show / episode|Programa / episodio|Émission / épisode|Программа / эпизод|البرنامج / الحلقة|Elsendo / epizodo
官方页|Official page|Página oficial|Page officielle|Официальная страница|الصفحة الرسمية|Oficiala paĝo
节目资料|Show information|Información del programa|Informations sur l’émission|Сведения о программе|معلومات البرنامج|Informoj pri la elsendo
没有匹配的排期。|No matching schedule entries.|No hay fechas programadas que coincidan.|Aucun horaire correspondant.|Подходящих записей в расписании нет.|لا توجد مواعيد مطابقة.|Neniuj kongruaj horaraj eroj.
刷新未完成，仍显示上次读取结果。|Refresh did not finish. Showing the last retrieved results.|La actualización no se completó. Se muestran los últimos resultados obtenidos.|Actualisation inachevée. Affichage des derniers résultats récupérés.|Обновление не завершилось. Показаны последние полученные результаты.|لم يكتمل التحديث. تُعرض آخر نتائج مسترجعة.|Aktualigo ne finiĝis. Montriĝas la lastaj prenitaj rezultoj.
节目资料包括|Show information includes data from|La información de programas incluye datos de|Les informations sur les émissions incluent des données de|Сведения о программах включают данные|تتضمن معلومات البرامج بيانات من|Informoj pri elsendoj inkluzivas datumojn de
提供的数据。授权协议|. License|. Licencia|. Licence|. Лицензия|. الترخيص|. Permesilo
目前可查询|Available for lookup|Disponible para consulta|Consultable|Доступно для поиска|متاح للبحث|Serĉebla
已获取官方榜单。|Official charts fetched.|Se obtuvieron las listas oficiales.|Classements officiels récupérés.|Официальные чарты получены.|استُرجعت القوائم الرسمية.|Oficialaj furorlistoj prenitaj.
暂时无法获取最新榜单。|The latest charts are temporarily unavailable.|Las listas más recientes no están disponibles temporalmente.|Les derniers classements sont temporairement indisponibles.|Свежие чарты временно недоступны.|أحدث القوائم غير متاحة مؤقتًا.|La plej novaj furorlistoj estas provizore nedisponeblaj.
当前筛选没有可导出的记录。|There are no records to export for these filters.|No hay registros que exportar con estos filtros.|Aucune entrée à exporter avec ces filtres.|Нет записей для экспорта по этим фильтрам.|لا توجد سجلات قابلة للتصدير تطابق هذه المرشحات.|Neniuj registroj eksporteblas kun ĉi tiuj filtriloj.
`.trim();

  const dictionary = Object.fromEntries((rows + '\n' + otherRows).split('\n').map(line => {
    const [key, ...values] = line.split('|');
    return [key, values];
  }));

  const templates = [
    [/^上榜\s+(\d+)\s+首$/, '$1 charting tracks|$1 canciones en listas|$1 titres classés|Треков в чартах: $1|عدد الأغاني المدرجة: $1|$1 kantoj en furorlistoj'],
    [/^(\d+)\s+首$/, 'Tracks: $1|Canciones: $1|Titres : $1|Треков: $1|الأغاني: $1|Kantoj: $1'],
    [/^已收录\s+(\d+)\s+条记录$/, 'Records: $1|Registros: $1|Entrées : $1|Записей: $1|السجلات: $1|Registroj: $1'],
    [/^符合条件\s+(\d+)\s+条$/, 'Matching records: $1|Registros coincidentes: $1|Entrées correspondantes : $1|Подходящих записей: $1|السجلات المطابقة: $1|Kongruaj registroj: $1'],
    [/^第\s+(\d+)\s*\/\s*(\d+)\s+页$/, 'Page $1 of $2|Página $1 de $2|Page $1 sur $2|Страница $1 из $2|الصفحة $1 من $2|Paĝo $1 el $2'],
    [/^名单共\s+(\d+)\s+位\s*·\s*符合条件\s+(\d+)\s+位\s*·\s*显示\s+(\d+)[–-](\d+)\s+位$/, 'Roster: $1 · Matches: $2 · Showing $3–$4|Artistas: $1 · Coincidencias: $2 · Se muestran $3–$4|Liste : $1 · Correspondances : $2 · Affichage de $3 à $4|В списке: $1 · Подошли: $2 · Показаны $3–$4|القائمة: $1 · المطابقون: $2 · المعروض: $3–$4|Listo: $1 · Kongruoj: $2 · Montrataj: $3–$4'],
    [/^名单共\s+(\d+)\s+位\s*·\s*符合条件\s+(\d+)\s+位$/, 'Roster: $1 · Matches: $2|Artistas: $1 · Coincidencias: $2|Liste : $1 · Correspondances : $2|В списке: $1 · Подошли: $2|القائمة: $1 · المطابقون: $2|Listo: $1 · Kongruoj: $2'],
    [/^(\d+)\s+位已关联平台档案。名单中的所有艺人都保留独立档案和关注入口。$/, '$1 artists with linked platform profiles. Each roster artist has a profile you can follow.|$1 artistas con perfiles de plataforma vinculados. Puedes seguir a cada artista del listado.|$1 artistes ont des profils de plateforme associés. Chaque artiste de la liste a un profil à suivre.|У $1 исполнителей связаны профили платформ. Можно подписаться на любого исполнителя из списка.|لدى $1 من الفنانين ملفات منصات مرتبطة. لكل فنان في القائمة ملف يمكنك متابعته.|$1 artistoj havas ligitajn platformajn profilojn. Ĉiu artisto en la listo havas propran sekveblan profilon.'],
    [/^(\d+)\s+个艺人平台档案$/, 'Artist platform profiles: $1|Perfiles de artistas en plataformas: $1|Profils d’artistes sur les plateformes : $1|Профилей исполнителей на платформах: $1|ملفات الفنانين على المنصات: $1|Platformaj artistaj profiloj: $1'],
    [/^个艺人平台条目\s*·\s*覆盖\s+(\d+)\s+张可选原榜$/, 'artist entries · $1 available charts|entradas de artistas · $1 listas disponibles|entrées d’artistes · $1 classements disponibles|записей об исполнителях · доступных чартов: $1|إدخالات للفنانين · القوائم المتاحة: $1|artistaj eroj · $1 disponeblaj furorlistoj'],
    [/^个歌曲平台条目\s*·\s*覆盖\s+(\d+)\s+张可选原榜$/, 'track entries · $1 available charts|entradas de canciones · $1 listas disponibles|titres · $1 classements disponibles|записей о треках · доступных чартов: $1|إدخالات للأغاني · القوائم المتاحة: $1|kantaj eroj · $1 disponeblaj furorlistoj'],
    [/^清除\s+(\d+)\s+个筛选$/, 'Clear $1 filters|Quitar filtros: $1|Effacer les filtres : $1|Сбросить фильтры: $1|مسح المرشحات: $1|Forigi filtrilojn: $1'],
    [/^另有\s+(\d+)\s+张榜单$/, '$1 more charts|Otras listas: $1|Autres classements : $1|Других чартов: $1|قوائم إضافية: $1|Pliaj furorlistoj: $1'],
    [/^榜单更新于\s+(\d{4}-\d{2}-\d{2})$/, 'Chart updated $1|Lista actualizada el $1|Classement mis à jour le $1|Чарт обновлён $1|حُدّثت القائمة في $1|Furorlisto aktualigita je $1'],
    [/^《(.+)》位列第\s+(\d+)$/, '“$1” ranks #$2|«$1» ocupa el puesto $2|« $1 » au rang $2|«$1» на месте № $2|«$1» في المركز $2|«$1» estas je rango $2'],
    [/^第\s+(\d+)\s+名$/, 'Rank #$1|Puesto $1|Rang $1|Место № $1|المركز $1|Rango $1'],
    [/^发行日期\s+(\d{4}-\d{2}-\d{2})$/, 'Release date $1|Fecha de lanzamiento $1|Date de sortie $1|Дата релиза $1|تاريخ الإصدار $1|Eldondato $1'],
    [/^曲风\s+(.+)$/, 'Genre: $1|Género: $1|Genre : $1|Жанр: $1|النمط الموسيقي: $1|Ĝenro: $1'],
    [/^QQ\s+完整播放日环比\s+([+-]?[\d.]+%)$/, 'QQ complete plays, daily change $1|Reproducciones completas en QQ, cambio diario $1|Écoutes complètes sur QQ, variation quotidienne $1|Полные прослушивания QQ, за день $1|الاستماعات الكاملة على QQ، التغيّر اليومي $1|Kompletaj aŭskultoj en QQ, taga ŝanĝo $1'],
    [/^QQ\s+完整播放周环比\s+([+-]?[\d.]+%)$/, 'QQ complete plays, weekly change $1|Reproducciones completas en QQ, cambio semanal $1|Écoutes complètes sur QQ, variation hebdomadaire $1|Полные прослушивания QQ, за неделю $1|الاستماعات الكاملة على QQ، التغيّر الأسبوعي $1|Kompletaj aŭskultoj en QQ, semajna ŝanĝo $1'],
    [/^(\S.*?)\s+·\s+(\d+)\s+首$/, '$1 · Tracks: $2|$1 · Canciones: $2|$1 · Titres : $2|$1 · Треков: $2|$1 · الأغاني: $2|$1 · Kantoj: $2'],
    [/^(\d+)\s+个匹配节目$/, 'Matching shows: $1|Programas coincidentes: $1|Émissions correspondantes : $1|Подходящих программ: $1|البرامج المطابقة: $1|Kongruaj elsendoj: $1'],
    [/^已显示\s+(\d+)\s*\/\s*(\d+)\s+条排期$/, 'Showing $1 of $2 schedule entries|Se muestran $1 de $2 fechas programadas|$1 horaires affichés sur $2|Показано $1 записей из $2|المعروض $1 من $2 من سجلات المواعيد|Montrataj $1 el $2 programeroj'],
    [/^再显示\s+(\d+)\s+条$/, 'Show $1 more|Mostrar $1 más|Afficher $1 de plus|Показать ещё $1|عرض $1 إضافية|Montri $1 pliajn'],
    [/^别名\s+(.+)$/, 'Aliases: $1|Nombres alternativos: $1|Alias : $1|Другие названия: $1|الأسماء البديلة: $1|Kromnomoj: $1'],
    [/^身份已解析\s+([\d,.]+)\s+人$/, 'Resolved artist identities: $1|Identidades de artistas verificadas: $1|Identités d’artistes vérifiées : $1|Подтверждённых исполнителей: $1|هويات الفنانين المؤكدة: $1|Konfirmitaj artistaj identecoj: $1'],
    [/^尚未取得候选\s+([\d,.]+)\s+人$/, 'Artists without candidates: $1|Artistas sin candidatos: $1|Artistes sans profil candidat : $1|Исполнителей без возможного профиля: $1|فنانون بلا ملفات مرشحة: $1|Artistoj sen kandidatoj: $1'],
    [/^在\s+(.+?)\s+查看\s+(.+)$/, 'View $2 on $1|Ver $2 en $1|Voir $2 sur $1|Смотреть $2 на $1|عرض $2 على $1|Vidi $2 en $1'],
    [/^已关注\s*(.+)$/, 'Following $1|Sigues a $1|Vous suivez $1|Вы подписаны на $1|تتابع الآن $1|Vi sekvas $1'],
    [/^已取消关注\s*(.+)$/, 'Unfollowed $1|Dejaste de seguir a $1|Vous ne suivez plus $1|Вы отписались от $1|ألغيت متابعة $1|Vi ne plu sekvas $1'],
    [/^Apple Music\s+·\s+曲库档案$/, 'Apple Music · Catalog profile|Apple Music · Perfil de catálogo|Apple Music · Profil de catalogue|Apple Music · Профиль каталога|Apple Music · ملف الكتالوج|Apple Music · Kataloga profilo'],
    [/^QQ 音乐\s+·\s+曲库档案$/, 'QQ Music · Catalog profile|QQ Music · Perfil de catálogo|QQ Music · Profil de catalogue|QQ Music · Профиль каталога|QQ Music · ملف الكتالوج|QQ Music · Kataloga profilo'],
    [/^·\s*查询于$/, '· Looked up|· Consultado el|· Recherché le|· Запрошено|· تم البحث في|· Serĉita je'],
    [/^(\d{4})年(\d{1,2})月(\d{1,2})日\s+(\d{1,2}:\d{2}(?::\d{2})?)$/, '$1-$2-$3 $4|$3/$2/$1 $4|$3/$2/$1 à $4|$3.$2.$1 $4|$3/$2/$1، $4|$1-$2-$3 $4'],
    [/^(\d{4})年(\d{1,2})月(\d{1,2})日$/, '$1-$2-$3|$3/$2/$1|$3/$2/$1|$3.$2.$1|$3/$2/$1|$1-$2-$3'],
    [/^(\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2})（北京时间）$/, '$1 (Beijing time)|$1 (hora de Pekín)|$1 (heure de Pékin)|$1 (пекинское время)|$1 (توقيت بكين)|$1 (pekina tempo)'],
  ].map(([pattern, values]) => [pattern, values.split('|')]);

  const chartNames = ['内地榜', '飙升榜', '流行指数榜', '新歌榜', '说唱榜', '抖音热歌榜'];
  for (const chart of chartNames) {
    dictionary['QQ 音乐 · ' + chart] = dictionary[chart].map(label => 'QQ Music · ' + label);
  }

  window.SHENGSHI_I18N_EXTENDED = dictionary;
  if (window.SHENGSHI_I18N?.register) {
    window.SHENGSHI_I18N.register(dictionary);
    window.SHENGSHI_I18N.registerPatterns?.(templates);
  } else {
    window.SHENGSHI_I18N_EXTRA = dictionary;
    window.SHENGSHI_I18N_EXTRA_PATTERNS = templates;
  }
})();
