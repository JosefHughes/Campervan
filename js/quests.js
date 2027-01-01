// Quest landmarks and quest lines, fetched after the first screen (app.js need('quests')), so their names
// never weigh on the first paint. Until then StillContent.LM is {} and QUESTS is [].
window.StillContent.PH = {}; window.StillContent.WHY = {}; window.StillContent.photos = fetch('data/photos.json').then(r => r.json()).then(p => { Object.assign(window.StillContent.PH, p); }).catch(() => {}); // sight id -> [artist, licence, licence link, Commons title] (tools/photos.py)
// Why each sight is worth the stop, one line in the traveller's language. No line, no sight: tests/accuracy.js checks.
window.StillContent.why = fetch(`data/why.${window.StillLang?.lang || 'en'}.json`).then(r => r.json()).then(w => { Object.assign(window.StillContent.WHY, w); }).catch(() => {});
Object.assign(window.StillContent, (() => {
  // Landmarks: [id, name, lat, lon]. The point is where a driver arrives (car park, visitor centre,
  // viewpoint), checked 2026-12-18 against OpenStreetMap-based Overture places; tests/accuracy.js keeps them reachable,
  // and the Nordic ones within 600 m of the thing itself (tools/sights.json, 2026-12-28).
  const L = [
    ['varanger','Varanger tourist route (Vardø)',70.3707,31.104],['havoysund','Havøysund tourist route',70.9951,24.662],
    ['senja','Senja tourist route (Tungeneset)',69.488,17.3324],['andoya','Andøya tourist route (Bleik)',69.2717,15.9585],
    ['lofoten','Lofoten tourist route (Reine)',67.9347,13.0949],['helgeland','Helgeland coast (Torghatten)',65.3933,12.0994],
    ['atlantic','Atlantic Ocean Road',63.0185,7.3652],['trollstigen','Trollstigen',62.454,7.6645],
    ['strynefjell','Old Strynefjell road (Videfossen)',61.9405,7.2741],['sognefjell','Sognefjellet',61.5651,7.9979],
    ['aurland','Aurlandsfjellet (Stegastein)',60.9086,7.2121],['gaular','Gaularfjellet (Likholefossen)',61.3272,6.2733],
    ['rondane','Rondane tourist route (Sohlbergplassen)',61.8805,10.1853],['valdresflye','Valdresflye',61.3897,8.8116],
    ['vidda','Hardangervidda (Vøringsfossen)',60.4276,7.2544],['hardanger','Hardanger (Steinsdalsfossen)',60.3705,6.1054],
    ['ryfylke','Ryfylke tourist route (Allmannajuvet)',59.6526,6.4648],['jaeren','Jæren coast (Ogna)',58.5318,5.7728],
    ['kullaberg','Kullaberg',56.3013,12.4522],['ales','Ales stenar, Österlen',55.3833,14.0625],
    ['smogen','Smögen, Bohuslän',58.3588,11.2219],['sandhamn','Sandhamn, Stockholm archipelago',59.2891,18.9062],
    ['hogakusten','High Coast',62.8037,17.9515],['faro','Fårö, Langhammars',57.9956,19.1807],
    ['fulufjallet','Fulufjället, Njupeskär',61.6363,12.7156],['siljan','Lake Siljan, Rättvik',60.8851,15.1171],
    ['tiveden','Tiveden',58.7167,14.6],['vildmark','Vildmarksvägen, Stekenjokk',65.0905,14.4587],
    ['ostersund','Jamtli, Östersund',63.1865,14.6387],['abisko','Abisko',68.3504,18.8316],
    ['jukkas','Jukkasjärvi',67.8509,20.5953],
    // Swedish gems outside the big names (Josef 2026-12-20: "places outside the top top places, e.g. Stendörren"):
    // the naturum, entrance car park or visitor point of each, from Overture places (OSM-based), checked 2026-12-20.
    ['stendorren','Stendörren',58.7443,17.3938],['skuleskogen','Skuleskogen',63.0856,18.4829],['skuleberget','Skuleberget',63.073,18.3557],
    ['stenshuvud','Stenshuvud',55.6561,14.2721],['hovshallar','Hovs Hallar',56.4689,12.7075],['kosterhavet','Kosterhavet',58.8737,11.1355],
    ['langejan','Långe Jan, Öland',56.196,16.3985],['byrum','Byrums raukar, Öland',57.2225,16.9523],['hoburgen','Hoburgen, Gotland',56.9235,18.132],
    ['storemosse','Store Mosse',57.2992,13.9328],['soderasen','Söderåsen',56.0389,13.2515],['takern','Tåkern',58.3326,14.822],
    ['hornborga','Hornborgasjön',58.3242,13.587],['valadalen','Vålådalen',63.1482,12.9643],['glaskogen','Glaskogen',59.5072,12.3717],
    ['gammelstad','Gammelstad, Luleå',65.6456,22.0301],['salagruva','Sala silvergruva',59.9068,16.5802],['falugruva','Falu gruva',60.5999,15.6173],
    ['sjofallet','Stora Sjöfallet',67.4768,18.3524],['kinnekulle','Kinnekulle',58.6036,13.4141],['lacko','Läckö',58.6723,13.2169],
    ['haverud','Håverud',58.8197,12.4153],['storforsen','Storforsen',65.8522,20.3978],['fjallbacka','Fjällbacka',58.588,11.2797],
    // Norway beyond the tourist routes, checked 2026-12-22 the same way: the car park or motorhome park where a van arrives.
    // Trolltunga is P1 in Tyssedal: the operator lets no campervan drive on to P2 (trolltunga.com/parking).
    ['geiranger','Geirangerfjorden, Geiranger',62.1031,7.2028],['preikestolen','Preikestolen',58.9913,6.1363],['nordkapp','Nordkapp',71.1685,25.7821],
    ['gjende','Besseggen, Gjendesheim',61.4946,8.8096],['nigardsbreen','Nigardsbreen',61.6513,7.2757],['bergen','Bergen',60.3536,5.3583],
    ['tromso','Tromsø',69.641,18.984],['roros','Røros',62.5747,11.3794],['trondheim','Trondheim',63.4382,10.4195],
    ['kjerag','Kjerag, Øygardstøl',59.0453,6.6502],['trolltunga','Trolltunga, Tyssedal',60.1206,6.571],['briksdal','Briksdalsbreen',61.6632,6.8215],
    ['flam','Flåm',60.8637,7.1151],['borgund','Borgund stavkirke',61.0483,7.8135],['heddal','Heddal stavkirke',59.5792,9.173],
    ['gausta','Gaustatoppen, Stavsro',59.8339,8.7139],['snohetta','Viewpoint Snøhetta',62.2261,9.5175],['saltstraumen','Saltstraumen',67.2331,14.6196],
    ['svartisen','Svartisen, Holandsvika',66.7235,13.6736],['alta','Alta Museum',69.947,23.1858],['runde','Runde',62.3993,5.6595],
    ['alesund','Ålesund, Aksla',62.4736,6.1593],['lindesnes','Lindesnes fyr',57.9842,7.048],['latefoss','Låtefossen',59.948,6.5833],
    ['henningsvaer','Henningsvær',68.1564,14.2086],['nusfjord','Nusfjord',68.0354,13.3461],
    ['innerdalen','Innerdalen',62.7381,8.7092],['kongsberg','Kongsberg sølvgruver',59.6305,9.6007],['gamlebyen','Gamlebyen, Fredrikstad',59.204,10.9523],
    ['loen','Loen Skylift',61.8748,6.84],
    ['koli','Koli',63.0964,29.8049],['nuuksio','Nuuksio',60.3095,24.5208],['nagu','Archipelago Trail, Nagu',60.1918,21.9106],
    ['hossa','Hossa',65.4423,29.5563],['saariselka','Saariselkä',68.4202,27.4188],['kilpis','Kilpisjärvi',69.0468,20.794],
    ['rovaniemi','Rovaniemi, Santa Claus Village',66.5448,25.8449],
    ['grenen','Grenen, Skagen',57.739,10.6341],['rabjerg','Råbjerg Mile',57.6541,10.4079],['thy','Thy National Park',56.9586,8.3688],
    ['mons','Møns Klint',54.9642,12.5522],
    // Finland beyond the quest line, checked 2026-12-22 the same way. Fiskars, Repovesi and Norway's Hamningberg are left out: no night for a van within reach.
    ['helsinki','Helsinki, Rastila',60.2092,25.1217],['turku','Turku, Turun linna',60.436,22.2275],['porvoo','Porvoo',60.3948,25.6511],
    ['rauma','Vanha Rauma',61.127,21.5117],['savonlinna','Olavinlinna, Savonlinna',61.8645,28.8959],['oulanka','Oulanka, Kiutaköngäs',66.3705,29.335],
    ['pallas','Pallastunturi',68.0458,24.0617],['inari','Inari, Siida',68.9099,27.0124],['svedjehamn','Svedjehamn, Kvarken',63.3605,21.3019],
    ['punkaharju','Punkaharju, Lusto',61.799,29.3196],['hanko','Hanko',59.8207,22.9656],
    ['kalajoki','Kalajoen hiekkasärkät',64.232,23.8005],['verla','Verla',61.0624,26.6368],['imatra','Imatrankoski',61.1695,28.7685],
    ['syote','Syöte',65.6353,27.6077],['rokua','Rokua',64.5707,26.4896],['helvetinjarvi','Helvetinjärvi',62.0575,23.8625],
    ['petajavesi','Petäjäveden vanha kirkko',62.25,25.1815],['kastelholm','Kastelholm, Åland',60.2322,20.0824],['pyha','Pyhätunturi',67.0197,27.2515],
    ['yllas','Ylläs, Kesänkijärvi',67.6034,24.2189],['lemmenjoki','Lemmenjoki',68.7588,26.2351],['tankavaara','Tankavaara',68.1805,27.0987],
    ['aulanko','Aulanko',61.0198,24.4487],['seitseminen','Seitseminen',61.9691,23.3604],['naantali','Naantali',60.4687,22.0182],
    // Denmark beyond the quest line, checked 2026-12-22 the same way.
    ['kobenhavn','København',55.6601,12.558],['ribe','Ribe',55.3244,8.7574],['romo','Rømø, Lakolk Strand',55.1454,8.4936],
    ['kronborg','Kronborg, Helsingør',56.0405,12.6151],['stevns','Stevns Klint, Boesdal',55.2601,12.3999],['rubjerg','Rubjerg Knude',57.4512,9.7941],
    ['molsbjerge','Mols Bjerge, Trehøje',56.2047,10.5321],['jelling','Jelling',55.7564,9.4172],['hammershus','Hammershus, Bornholm',55.2722,14.7614],
    ['aarhus','Aarhus, Den Gamle By',56.1575,10.192],['kalo','Kalø slotsruin',56.2837,10.4816],['bulbjerg','Bulbjerg',57.1561,9.0266],
    ['himmelbjerget','Himmelbjerget',56.1023,9.6862],['egeskov','Egeskov Slot',55.171,10.4851],['bovbjerg','Bovbjerg Fyr',56.5131,8.1202],
    ['blavandshuk','Blåvandshuk Fyr',55.5562,8.0841],['tirpitz','Tirpitz, Blåvand',55.5495,8.1719],['roskilde','Vikingeskibsmuseet, Roskilde',55.6497,12.0777],
    ['fynshoved','Fyns Hoved',55.6104,10.5953],['mariager','Mariager',56.6542,9.9754],['lindholm','Lindholm Høje',57.0784,9.9126],
    ['rebild','Rebild Bakker',56.8313,9.8421],['fyrkat','Fyrkat, Hobro',56.6249,9.7812],['dybbol','Dybbøl Banke',54.9065,9.7522],
    ['aeroskobing','Ærøskøbing',54.8945,10.4014],
    ['sagres','Cabo de São Vicente',37.023,-8.9965],['piedade','Ponta da Piedade, Lagos',37.0813,-8.6694],['benagil','Benagil',37.0873,-8.4267],
    ['riaformosa','Ria Formosa, Olhão',37.0237,-7.841],['tavira','Tavira',37.1231,-7.6425],['odeceixe','Odeceixe',37.441,-8.7977],
    ['evora','Évora',38.5654,-7.9093],['marvao','Marvão',39.394,-7.3742],['milfontes','Vila Nova de Milfontes',37.7257,-8.7831],
    ['batalha','Mosteiro da Batalha',39.6602,-8.8261],['costanova','Costa Nova, Ílhavo',40.6108,-8.7524],['conimbriga','Conímbriga',40.0984,-8.4903],
    ['ronda','Ronda',36.7486,-5.1615],['grazalema','Grazalema',36.7582,-5.3644],['caminito','Caminito del Rey (north entrance)',36.9317,-4.8019],
    ['tarifa','Tarifa',36.0112,-5.6019],['rocio','Doñana, El Rocío',37.1305,-6.4804],['alhambra','Alhambra, Granada',37.1722,-3.5817],
    ['albufera','L\'Albufera, El Palmar',39.31,-0.3183],['ifach','Penyal d\'Ifac, Calp',38.6333,0.0758],['guadalest','Guadalest',38.6762,-0.1966],
    ['xabia','Cap de la Nau, Xàbia',38.7346,0.2286],['elx','Palmeral, Elx',38.2614,-0.6889],['calblanque','Calblanque (Las Cobaticas)',37.6084,-0.7576],
    // Europe-wide quest lines (2026-12-19): main car park or visitor centre of each sight; old towns: a car park outside the centre.
    ['msm','Mont-Saint-Michel (visitor car park)',48.6146,-1.5097],['etretat','Étretat cliffs',49.7069,0.2045],
    ['stmalo','Saint-Malo walls',48.644,-1.9932],['ploumanach','Pink Granite Coast, Ploumanac\'h',48.83,-3.488],
    ['carnac','Carnac stones',47.5946,-3.082],['pointeduraz','Pointe du Raz',48.039,-4.724],
    ['verdon','Gorges du Verdon (Point Sublime)',43.7967,6.3968],['valensole','Valensole lavender plateau',43.8363,5.9869],
    ['gordes','Gordes',43.9113,5.2006],['pontdugard','Pont du Gard',43.9476,4.5357],['calanques','Calanques, Cassis',43.2284,5.5333],
    ['camargue','Camargue, Saintes-Maries-de-la-Mer',43.452,4.429],['pilat','Dune du Pilat',44.589,-1.212],
    ['biarritz','Biarritz',43.4832,-1.5586],['gavarnie','Cirque de Gavarnie',42.735,-0.01],['carcassonne','Carcassonne Cité',43.2045,2.3736],
    ['rocamadour','Rocamadour',44.8067,1.6286],['sarlat','Sarlat-la-Canéda',44.8944,1.2128],['chamonix','Chamonix-Mont-Blanc',45.9237,6.8694],
    ['annecy','Lake Annecy',45.9051,6.1489],['mercantour','Gorges du Cians and Valberg',44.095,6.931],
    ['vercors','Vercors, Pont-en-Royans',45.063,5.342],['bourget','Lac du Bourget, Aix-les-Bains',45.697,5.889],
    ['braies','Lago di Braies',46.6946,12.0857],['misurina','Lago di Misurina (Tre Cime)',46.581,12.254],
    ['cortina','Cortina d\'Ampezzo',46.5334,12.1364],['ortisei','Val Gardena, Ortisei',46.5746,11.672],
    ['carezza','Lago di Carezza',46.4093,11.5753],['garda','Lake Garda, Riva del Garda',45.885,10.842],
    ['pienza','Val d\'Orcia, Pienza',43.0761,11.6802],['sangimignano','San Gimignano',43.4616,11.0399],['siena','Siena',43.3157,11.3165],
    ['pisa','Pisa, Field of Miracles',43.723,10.3966],['levanto','Cinque Terre, Levanto',44.17,9.611],
    ['montepulciano','Montepulciano',43.0958,11.7875],['sorrento','Sorrento and the Amalfi coast',40.6233,14.3715],
    ['pompeii','Pompeii',40.7489,14.4848],['matera','Matera',40.6797,16.5894],['alberobello','Alberobello trulli',40.7783,17.2385],
    ['polignano','Polignano a Mare',40.994,17.2156],['vieste','Gargano, Vieste',41.882,16.177],
    ['etna','Etna, Rifugio Sapienza',37.699,14.999],['taormina','Taormina',37.8552,15.2986],
    ['agrigento','Valley of the Temples, Agrigento',37.29,13.585],['scaladeiturchi','Scala dei Turchi',37.29,13.472],
    ['cefalu','Cefalù',38.038,14.022],['sanvito','San Vito Lo Capo',38.174,12.734],['plitvice','Plitvice Lakes (entrance 1)',44.901,15.609],
    ['krka','Krka waterfalls, Lozovac',43.8,15.972],['dubrovnik','Dubrovnik',42.6426,18.111],['rovinj','Rovinj',45.0751,13.6492],
    ['bled','Lake Bled',46.364,14.094],['bovec','Soča valley, Bovec',46.338,13.552],['lauterbrunnen','Lauterbrunnen valley',46.5934,7.9078],
    ['tasch','Zermatt via Täsch',46.07,7.778],['lucerne','Lucerne',47.0502,8.3093],['rhinefalls','Rhine Falls',47.678,8.615],
    ['hallstatt','Hallstatt (Lahn car parks)',47.555,13.646],['zellamsee','Zell am See',47.325,12.794],
    ['neuschwanstein','Neuschwanstein, Hohenschwangau',47.5576,10.74],['rothenburg','Rothenburg ob der Tauber',49.3819,10.1888],
    ['konigssee','Königssee',47.594,12.987],['triberg','Triberg waterfalls',48.13,8.231],['loreley','Loreley, Rhine valley',50.139,7.729],
    ['konigsstuhl','Königsstuhl, Rügen',54.562,13.625],['lubeck','Holstentor, Lübeck',53.8709,10.6791],['schwerin','Schweriner Schloss',53.6266,11.413],
    ['muritz','Müritz, Waren',53.5159,12.6805],['sanssouci','Sanssouci, Potsdam',52.4054,13.034],['spreewald','Spreewald, Lübbenau',51.8615,13.9681],
    ['rakotz','Rakotzbrücke, Kromlau',51.5376,14.6367],['dresden','Frauenkirche, Dresden',51.0618,13.728],['quedlinburg','Quedlinburg',51.787,11.1347],
    ['wernigerode','Schloss Wernigerode, Harz',51.8385,10.7957],['rammelsberg','Rammelsberg, Goslar',51.8885,10.4192],['wartburg','Wartburg, Eisenach',50.9657,10.3182],
    ['bamberg','Bamberg',49.8845,10.9032],['eltz','Burg Eltz',50.2115,7.3391],['trier','Porta Nigra, Trier',49.7691,6.629],
    ['mullerthal','Schiessentümpel, Müllerthal',49.7803,6.2971],['vianden','Château de Vianden',49.9369,6.2055],['monschau','Monschau, Eifel',50.5539,6.2324],
    ['externsteine','Externsteine',51.869,8.9254],['ording','Ordinger Strand, St. Peter-Ording',54.3327,8.5963],['undeloh','Lüneburger Heide, Undeloh',53.1921,9.9766],
    ['dinant','Citadelle de Dinant',50.261,4.9163],
    ['bastei','Bastei, Saxon Switzerland',50.962,14.071],['cochem','Cochem, Moselle',50.1531,7.1662],['giethoorn','Giethoorn',52.7271,6.088],
    ['kinderdijk','Kinderdijk windmills',51.884,4.639],['veluwe','Hoge Veluwe (Otterlo entrance)',52.0937,5.7868],['bruges','Bruges',51.1967,3.2151],
    ['durbuy','Durbuy',50.3472,5.4429],['texel','Texel',53.055,4.797],['glencoe','Glencoe',56.6826,-5.096],
    ['storr','Old Man of Storr, Skye (car park)',57.4957,-6.158],['eileandonan','Eilean Donan',57.274,-5.516],
    ['urquhart','Loch Ness, Drumnadrochit',57.335,-4.48],['jogroats','John o\'Groats',58.644,-3.07],
    ['cairngorms','Cairngorms, Aviemore',57.195,-3.825],['keswick','Lake District, Keswick',54.601,-3.135],
    ['llanberis','Snowdonia, Llanberis',53.117,-4.129],['landsend','Land\'s End',50.066,-5.714],
    ['durdledoor','Durdle Door, Lulworth',50.622,-2.272],['castleton','Peak District, Castleton',53.344,-1.776],
    ['stonehenge','Stonehenge visitor centre',51.184,-1.862],['moher','Cliffs of Moher',52.972,-9.426],
    ['causeway','Giant\'s Causeway',55.233,-6.517],['slea','Slea Head, Dingle',52.111,-10.45],
    ['killarney','Killarney, Ring of Kerry',52.059,-9.504],['kylemore','Kylemore Abbey, Connemara',53.561,-9.889],
    ['glendalough','Glendalough',53.011,-6.329],['covadonga','Picos de Europa, Covadonga',43.308,-5.057],
    ['donostia','San Sebastián',43.318,-1.981],['gaztelugatxe','San Juan de Gaztelugatxe',43.447,-2.784],
    ['catedrales','Playa de las Catedrales',43.553,-7.157],['santiago','Santiago de Compostela',42.8846,-8.5443],
    ['bardenas','Bardenas Reales, Arguedas',42.177,-1.6],['nazare','Nazaré',39.605,-9.073],['sintra','Sintra',38.81,-9.3767],
    ['obidos','Óbidos',39.361,-9.157],['regua','Douro valley, Peso da Régua',41.163,-7.787],['geres','Peneda-Gerês, Gerês',41.728,-8.163],
    ['manteigas','Serra da Estrela, Manteigas',40.401,-7.539],['meteora','Meteora, Kalambaka',39.706,21.627],
    ['delphi','Delphi',38.482,22.501],['epidaurus','Epidaurus theatre',37.596,23.075],['olympia','Ancient Olympia',37.638,21.63],
    ['nafplio','Nafplio',37.567,22.805],['voidokilia','Voidokilia beach',36.965,21.662],
    ['hrensko','Bohemian Switzerland, Hřensko',50.874,14.245],['krumlov','Český Krumlov',48.8138,14.3127],
    ['zakopane','Tatras, Zakopane',49.299,19.949],['wieliczka','Wieliczka salt mine',49.983,20.055],
    ['krakow','Kraków old town',50.054,19.936],['morskieoko','Morskie Oko (Palenica Białczańska)',49.255,20.105],
  ];
  // What each sight is for the trip builder: [tier 1 must-see / 2 gem, hours to spend, kinds, best months from-to].
  // Kinds: c coast, l lakes, m mountains, f nature and hikes, t towns and culture, a arctic light; x no cars (boat or foot only), y needs a long car ferry (over 2 h)
  // or on foot (the road trip builder leaves it out). Sweden first, then
  // outwards (tools/reach.py order); a landmark without a row counts as a must-see worth a day.
  const SEE = {
    hogakusten: [1, 16, 'cfm'], siljan: [1, 16, 'lt'], fulufjallet: [1, 8, 'mf', 5, 10], tiveden: [1, 8, 'fl'], kullaberg: [1, 8, 'cf'],
    ales: [2, 3, 'ct'], smogen: [1, 8, 'ct'], sandhamn: [1, 8, 'ctx'], faro: [1, 16, 'cfy'], vildmark: [1, 8, 'm', 6, 9],
    ostersund: [2, 4, 't'], abisko: [1, 16, 'mfa'], jukkas: [2, 4, 'ta'],
    stendorren: [2, 4, 'cf'], skuleskogen: [2, 6, 'fc'], skuleberget: [2, 4, 'fm'], stenshuvud: [2, 4, 'cf'], hovshallar: [2, 3, 'cf'],
    kosterhavet: [2, 6, 'cf', 5, 9], langejan: [2, 3, 'cf'], byrum: [2, 2, 'c'], hoburgen: [2, 3, 'cy'], storemosse: [2, 4, 'f'],
    soderasen: [2, 5, 'f'], takern: [2, 3, 'lf'], hornborga: [2, 3, 'lf', 3, 5], valadalen: [2, 8, 'mf', 6, 9], glaskogen: [2, 6, 'lf', 5, 10],
    gammelstad: [2, 3, 't'], salagruva: [2, 3, 't'], falugruva: [2, 3, 't'], sjofallet: [2, 6, 'mfa', 6, 9], kinnekulle: [2, 4, 'lf'],
    lacko: [2, 3, 'lt'], haverud: [2, 3, 'lt', 5, 9], storforsen: [2, 3, 'f'], fjallbacka: [2, 4, 'ct'],
    // Norway, Denmark, Finland: tourist routes are a day of driving and stops; fjord and arctic roads close in winter (C.WINTER).
    varanger: [1, 8, 'ca'], havoysund: [1, 8, 'ca'], senja: [1, 16, 'cma'], andoya: [1, 8, 'ca'], lofoten: [1, 24, 'cma'], helgeland: [1, 8, 'c'],
    atlantic: [1, 6, 'c'], trollstigen: [1, 8, 'm', 6, 9], strynefjell: [1, 6, 'm', 6, 9], sognefjell: [1, 6, 'm', 6, 9], aurland: [1, 8, 'mc'],
    gaular: [1, 6, 'm'], rondane: [1, 8, 'mf'], valdresflye: [1, 6, 'm', 6, 9], vidda: [1, 8, 'mf'], hardanger: [1, 8, 'cm'],
    geiranger: [1, 8, 'cm', 5, 10], preikestolen: [1, 6, 'mf', 4, 10], nordkapp: [1, 6, 'ca'], gjende: [1, 8, 'mlf', 6, 9],
    nigardsbreen: [1, 5, 'mf', 5, 9], bergen: [1, 8, 'ct'], tromso: [1, 8, 'cta'], roros: [1, 5, 't'], trondheim: [1, 6, 't'],
    kjerag: [2, 8, 'mf', 6, 9], trolltunga: [2, 9, 'mf', 6, 9], briksdal: [2, 4, 'mf', 5, 10], flam: [2, 5, 'cm'], borgund: [2, 2, 't', 5, 9],
    heddal: [2, 2, 't', 5, 9], gausta: [2, 6, 'mf', 6, 9], snohetta: [2, 3, 'mf', 6, 10], saltstraumen: [2, 3, 'c'], svartisen: [2, 6, 'mf', 6, 9],
    alta: [2, 3, 'ta'], runde: [2, 5, 'cf', 4, 8], alesund: [2, 4, 'ct'], lindesnes: [2, 3, 'c'], latefoss: [2, 1, 'm'],
    henningsvaer: [2, 4, 'ct'], nusfjord: [2, 2, 'ct'], innerdalen: [2, 8, 'mf', 6, 9], kongsberg: [2, 3, 't', 5, 9], gamlebyen: [2, 3, 't'], loen: [2, 4, 'm'],
    ryfylke: [1, 8, 'cm'], jaeren: [1, 6, 'c'], koli: [1, 8, 'lf'], nuuksio: [2, 5, 'lf'], nagu: [1, 8, 'c'], hossa: [1, 8, 'lf'],
    konigsstuhl: [1, 6, 'cf'], lubeck: [1, 6, 't'], schwerin: [2, 4, 'tl'], muritz: [1, 8, 'lf'], sanssouci: [1, 6, 't'], spreewald: [1, 8, 'lf'], rakotz: [2, 2, 'f'],
    dresden: [1, 8, 't'], quedlinburg: [1, 5, 't'], wernigerode: [2, 4, 'tm'], rammelsberg: [2, 4, 't'], wartburg: [1, 4, 't'], bamberg: [2, 5, 't'], eltz: [1, 4, 'tf'],
    trier: [1, 5, 't'], mullerthal: [1, 5, 'f'], vianden: [1, 4, 't'], monschau: [2, 3, 't'], externsteine: [2, 3, 'f'], ording: [1, 6, 'c'], undeloh: [2, 5, 'f'],
    dinant: [2, 4, 't'],
    saariselka: [1, 8, 'mfa'], kilpis: [1, 8, 'mfa'], rovaniemi: [1, 8, 'ta'], grenen: [1, 4, 'c'], rabjerg: [1, 4, 'c'], thy: [1, 8, 'cf'], mons: [1, 6, 'cf'],
    helsinki: [1, 8, 'ct'], turku: [1, 5, 'ct'], porvoo: [1, 4, 't'], rauma: [1, 4, 't'], savonlinna: [1, 5, 'lt'], oulanka: [1, 8, 'f', 5, 10],
    pallas: [1, 8, 'mfa'], inari: [1, 6, 'tla'], svedjehamn: [1, 5, 'cf', 5, 10], punkaharju: [2, 4, 'lf'],
    hanko: [2, 4, 'c'], kalajoki: [2, 4, 'c', 6, 8], verla: [2, 2, 't', 5, 9], imatra: [2, 2, 'f', 6, 8], syote: [2, 5, 'f'], rokua: [2, 4, 'f'],
    helvetinjarvi: [2, 4, 'f', 5, 10], petajavesi: [2, 2, 't', 6, 8], kastelholm: [2, 4, 'cty', 5, 9], pyha: [2, 5, 'mfa'], yllas: [2, 5, 'mfa'],
    lemmenjoki: [2, 6, 'f', 6, 9], tankavaara: [2, 2, 't', 6, 9], aulanko: [2, 3, 'lf'], seitseminen: [2, 4, 'f', 5, 10], naantali: [2, 3, 'ct', 5, 9],
    kobenhavn: [1, 8, 'ct'], ribe: [1, 5, 't'], romo: [1, 6, 'cf'], kronborg: [1, 4, 'ct'], stevns: [1, 4, 'cf'], rubjerg: [1, 3, 'cf'],
    molsbjerge: [1, 5, 'cf'], jelling: [1, 3, 't'], hammershus: [1, 8, 'ct'], aarhus: [2, 5, 't'], kalo: [2, 2, 'ct'], bulbjerg: [2, 2, 'cf'],
    himmelbjerget: [2, 3, 'lf'], egeskov: [2, 4, 't', 4, 10], bovbjerg: [2, 2, 'c'], blavandshuk: [2, 2, 'c'], tirpitz: [2, 3, 't'], roskilde: [2, 4, 't'],
    fynshoved: [2, 3, 'cf'], mariager: [2, 2, 't'], lindholm: [2, 2, 't'], rebild: [2, 3, 'f'], fyrkat: [2, 2, 't', 5, 9], dybbol: [2, 2, 't'],
    aeroskobing: [2, 6, 'ct'],
    // Portugal
    sagres: [1, 3, 'c'], piedade: [1, 3, 'c'], benagil: [1, 4, 'cf'], riaformosa: [2, 5, 'cf'], tavira: [2, 4, 'tc'], odeceixe: [2, 4, 'c'],
    nazare: [1, 4, 'ct'], sintra: [1, 8, 't'], obidos: [2, 3, 't'], regua: [1, 6, 'ft'], geres: [1, 16, 'mf'], manteigas: [1, 8, 'mf'],
    evora: [1, 5, 't'], marvao: [1, 4, 'tm'], milfontes: [2, 5, 'cf'], batalha: [1, 2, 't'], costanova: [2, 3, 'ct'], conimbriga: [2, 3, 't'],
  };
  const LM = Object.fromEntries(L.map(([id,name,lat,lon]) => [id,{id,name,lat,lon}]));
  const Q = (id,name,need,ids,color) => ({id,name,need,ids,color,xp:300+need*80});
  const QUESTS = [
    Q('ntr-north','Tourist Routes: Arctic Norway',3,['varanger','havoysund','senja','andoya','lofoten','helgeland'],'#5aa9ff'),
    Q('ntr-fjord','Tourist Routes: Fjord Norway',3,['atlantic','trollstigen','strynefjell','sognefjell','aurland','gaular'],'#ff5d3a'),
    Q('ntr-south','Tourist Routes: Mountains and South',3,['rondane','valdresflye','vidda','hardanger','ryfylke','jaeren'],'#ffd166'),
    Q('se-coast','Swedish Coast to Coast',4,['kullaberg','ales','smogen','sandhamn','hogakusten','faro'],'#3fb6c9'),
    Q('se-wild','Into the Swedish Wild',4,['fulufjallet','siljan','tiveden','vildmark','ostersund','abisko','jukkas'],'#7fd17a'),
    Q('fi','Finnish Lakes and Fells',4,['koli','nuuksio','nagu','hossa','saariselka','kilpis','rovaniemi'],'#b8c4ff'),
    Q('pt-algarve','Algarve Cliffs and Coves',3,['sagres','piedade','benagil','riaformosa','tavira','odeceixe'],'#ffb347'),
    Q('es-andalucia','Andalusia: White Villages and Wild Coast',3,['ronda','grazalema','caminito','tarifa','rocio','alhambra'],'#ff7b6b'),
    Q('es-levante','Valencia and the Costa Blanca',3,['albufera','ifach','guadalest','xabia','elx','calblanque'],'#4fd1c5'),
    Q('dk','Danish Edges',3,['grenen','rabjerg','thy','mons'],'#ff8fab'),
    Q('fr-west','Brittany and Normandy Shores',3,['msm','etretat','stmalo','ploumanach','carnac','pointeduraz'],'#7ab8ff'),
    Q('fr-provence','Provence: Gorges, Lavender and Light',3,['verdon','valensole','gordes','pontdugard','calanques','camargue'],'#b69cff'),
    Q('fr-southwest','Atlantic Dunes to the Pyrenees',3,['pilat','biarritz','gavarnie','carcassonne','rocamadour','sarlat'],'#ffcf70'),
    Q('fr-alps','French Alps and Lakes',3,['chamonix','annecy','bourget','vercors','mercantour'],'#8fe3d0'),
    Q('it-dolomites','Dolomites and Lake Garda',3,['braies','misurina','cortina','ortisei','carezza','garda'],'#9ad0ff'),
    Q('it-tuscany','Tuscany and the Cinque Terre',3,['pienza','sangimignano','siena','pisa','levanto','montepulciano'],'#ffb070'),
    Q('it-south','Southern Italy: Ruins, Trulli and Sea',3,['sorrento','pompeii','matera','alberobello','polignano','vieste'],'#ff9b85'),
    Q('it-sicily','Sicily Round the Volcano',3,['etna','taormina','agrigento','scaladeiturchi','cefalu','sanvito'],'#ff7f7f'),
    Q('adriatic','Adriatic Lakes and Old Towns',3,['plitvice','krka','dubrovnik','rovinj','bled','bovec'],'#5fd3e0'),
    Q('alps','Heart of the Alps',3,['lauterbrunnen','tasch','lucerne','rhinefalls','hallstatt','zellamsee'],'#c7d7ff'),
    Q('de','Germany: Castles, Rivers and Rocks',4,['neuschwanstein','rothenburg','konigssee','triberg','loreley','bastei','cochem'],'#ffd166'),
    Q('benelux','Low Countries: Canals and Windmills',3,['giethoorn','kinderdijk','veluwe','bruges','durbuy','texel'],'#ff9f5a'),
    Q('gb-scotland','Scottish Highlands and Skye',3,['glencoe','storr','eileandonan','urquhart','jogroats','cairngorms'],'#a0c4ff'),
    Q('gb-england','England and Wales: Coast and Fells',3,['keswick','llanberis','landsend','durdledoor','castleton','stonehenge'],'#9fe0a0'),
    Q('ie','Wild Atlantic Ireland',3,['moher','causeway','slea','killarney','kylemore','glendalough'],'#7fdc9a'),
    Q('es-north','Green Spain: Picos to Galicia',3,['covadonga','donostia','gaztelugatxe','catedrales','santiago','bardenas'],'#6fd6a8'),
    Q('pt-north','Portugal: Big Waves to the Douro',3,['nazare','sintra','obidos','regua','geres','manteigas'],'#ffc27a'),
    Q('gr','Greece: Monasteries and Ancient Sites',3,['meteora','delphi','epidaurus','olympia','nafplio','voidokilia'],'#79b8ff'),
    Q('central','Central Europe: Sandstone and Tatras',3,['hrensko','krumlov','zakopane','wieliczka','krakow','morskieoko'],'#e0a3ff'),
  ];
  return {LM, QUESTS, SEE};
})());
// Have you been to a sight? Your own word first (S.been: when you said so, 0 for "not yet"), else a night within 3 km of it. A night 3 to 15 km
// away still counts for its quest line, but proves no visit: the app asks (js/been.js) instead of quietly leaving the place out of every trip.
const nightBy = (id, km) => S.checkins.filter(c => hav(c, C.LM[id]) <= km).at(-1);
const been = id => S.been?.[id] != null ? S.been[id] > 0 : !!C.LM[id] && !!nightBy(id, 3);
const beenIds = () => Object.keys(C.LM).filter(been);
// One way in and out for every screen, so the map, trips, quests and your collection always agree. A trip further back redraws when you return to it.
function setBeen(ids, yes = true) {
  const b = {...S.been}, st = {...S.stood};
  for (const id of [ids].flat()) if (yes) b[id] ||= Date.now(); else { delete st[id]; if (nightBy(id, 15)) b[id] = 0; else delete b[id]; }
  S.been = b; S.stood = st; save(); refresh(); refreshRoute();
  for (const s of sheetStack) if (s.trip) s.redo = () => { if (route?.plan && route.pick) replan(route, '', s.top); else { openRoute(); sheet.scrollTop = s.top; } };
}
// Where a choice and the game meet: the quest line these sights bring closest to its end, with the count they would make. Nothing when they add nothing.
function questLine(ids, when) {
  const g = ST.quests.map(({q, got}) => ({q, was: got.length, now: new Set([...got, ...ids.filter(id => q.ids.includes(id))]).size})).filter(x => x.was < x.q.need && x.now > x.was)
    .map(x => ({...x, now: Math.min(x.now, x.q.need)})).sort((a, b) => b.now / b.q.need - a.now / a.q.need || b.now - a.now)[0];
  return g ? `<div class="qline game" style="--q:${g.q.color}"><p><b>${esc(g.q.name)}</b><span>${when}: ${g.now} of ${g.q.need}</span></p><div class="qbar"><i style="width:${g.was / g.q.need * 100}%"></i><i style="width:${(g.now - g.was) / g.q.need * 100}%"></i></div></div>` : '';
}
if (typeof questsLoaded === 'function') questsLoaded();
