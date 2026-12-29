/**
 * build/jsonld.js — JSON-LD schema builder
 * Handles: WebPage, TechArticle, Product, Service schemas
 */
const { SITE_BASE } = require('./config');
const { buildPlatformVariants } = require('./fixture-platforms');

// Ensure image/logo URLs are absolute (JSON-LD requires full URLs)
function absUrl(url) {
  // 与 build/page.js 的 ogImage 默认值保持一致；og-default.jpg 从未存在过，
  // 会让 JSON-LD 的 image 指向 404（Check 14 已能拦住这类问题）。
  if (!url) return SITE_BASE + 'images/logo-yakeen.png';
  if (/^https?:\/\//i.test(url)) return url;
  // Remove leading ./ or / and any ../ segments for clean absolute URL
  let clean = url.replace(/^\.\//, '').replace(/^\//, '');
  // Handle relative paths with ../ by just taking the filename part after images/
  const imgMatch = clean.match(/(images\/.+)$/i);
  if (imgMatch) return SITE_BASE + imgMatch[1];
  return SITE_BASE + clean;
}

// Arabic FAQ Q&A set — mirrors the visible FAQ section on Arabic pages
const ARABIC_FAQ_MAIN_ENTITY = [
  {
    '@type': 'Question',
    name: 'ما الذي يميّز ياكين للإضاءة عن شركات الإضاءة الأخرى؟',
    acceptedAnswer: {
      '@type': 'Answer',
      text: 'ياكين للإضاءة شريك هندسي متخصص في الإضاءة المعمارية عالية المواصفات، وليس مجرد شركة تجارية. نهندس ونراقب جودة الوحدات عبر شركاء إنتاج معتمدين، مع دعم شهادات SASO وG-Mark وCE. مراجعة المواصفات خلال 48 ساعة، وضمان 5 سنوات، وعينات متاحة قبل الالتزام.',
    },
  },
  {
    '@type': 'Question',
    name: 'هل منتجاتكم معتمدة للسعودية والشرق الأوسط؟',
    acceptedAnswer: {
      '@type': 'Answer',
      text: 'نعم. خطوط منتجاتنا الأساسية حاصلة على شهادة كفاءة الطاقة SASO 2902 وشهادة علامة G-Mark بالكامل. نوفر دعماً كاملاً لتسجيل سابر/IECEE، وامتثال MOIAT/ECAS لدولة الإمارات، وحزم وثائق كاملة لتخليص جمركي سلس في جميع دول مجلس التعاون الخليجي.',
    },
  },
  {
    '@type': 'Question',
    name: 'ما هو الحد الأدنى لحجم المشروع؟',
    acceptedAnswer: {
      '@type': 'Answer',
      text: 'لا يوجد حد أدنى صارم للوحدات الهندسية عالية المواصفات. نعمل مع مشاريع بجميع الأحجام — من محلات التجزئة البوتيك إلى التطويرات الفندقية واسعة النطاق. نقدم المواصفات والتسعير لـ 5 وحدات أو 5000 وحدة، وكل مشروع يحصل على نفس الاهتمام الهندسي ومراقبة الجودة.',
    },
  },
  {
    '@type': 'Question',
    name: 'كم يستغرق مشروع الإضاءة الهندسي؟',
    acceptedAnswer: {
      '@type': 'Answer',
      text: 'الجدول الزمني المعتاد: 48 ساعة للعرض التقديمي والتسعير، 7–10 أيام لتطوير العينة الهندسية، 20–30 يوماً للإنتاج الكمي، و15–25 يوماً للشحن البحري. تتوفر خيارات مستعجلة للمشاريع العاجلة، ونوفر وثائق كاملة لمراقبة الجودة والشهادات قبل الشحن.',
    },
  },
];

function buildPageSchema(fm, base) {
  const schemas = [];
  const type = fm.type || 'webpage';

  // WebPage schema (all pages)
  // WebPage schema (all pages)
  const webPage = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': fm.canonical + '#webpage',
    url: fm.canonical,
    name: fm.title,
    description: fm.description,
    inLanguage: fm.lang || 'en',
    isPartOf: {
      '@type': 'WebSite',
      '@id': SITE_BASE + '#website',
    },
  };
  // 内容最后复核日期。只取 front-matter 里人工确认过的日期，不拿构建时间冒充
  // —— 每次部署都写「今天」会让 lastmod 变成噪音，Google 会直接忽略。
  if (fm.dateModified) webPage.dateModified = fm.dateModified;
  else if (fm.datePublished) webPage.dateModified = fm.datePublished;
  if (fm.datePublished) webPage.datePublished = fm.datePublished;
  schemas.push(webPage);

  // Article schema (blog posts, insights, guides)
  if (type === 'article' || fm.datePublished) {
    const article = {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      '@id': fm.canonical + '#article',
      headline: fm.title,
      description: fm.description,
      image: fm.imageAlt
        ? [{ '@type': 'ImageObject', url: absUrl(fm.ogImage), caption: fm.imageAlt }]
        : [absUrl(fm.ogImage)],
      datePublished: fm.datePublished || '',
      dateModified: fm.dateModified || fm.datePublished || '',
      author: {
        '@type': 'Person',
        name: 'Alan Ma',
        url: SITE_BASE + 'about',
        worksFor: {
          '@type': 'Organization',
          name: 'Yakeen Lighting',
          url: SITE_BASE,
        },
      },
      publisher: {
        '@type': 'Organization',
        name: 'Yakeen Lighting',
        logo: {
          '@type': 'ImageObject',
          url: SITE_BASE + 'images/logo-yakeen.png',
        },
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': fm.canonical,
      },
      inLanguage: fm.lang || 'en',
      articleSection: fm.articleSection || 'Lighting Specification',
    };

    if (fm.keywords) article.keywords = fm.keywords;
    if (fm.articleBody) article.articleBody = fm.articleBody;
    if (fm.expertiseLevel) article.educationalLevel = fm.expertiseLevel;

    // GEO / AI-answer metadata (2026-12-19): entity topics, cited standards,
    // word count, blog membership and speakable summary targets so answer
    // engines can extract, attribute and quote the article reliably.
    const metaHay = ((fm.title || '') + ' ' + (fm.description || '') + ' ' + (fm.keywords || '')).toLowerCase();
    const hay = metaHay + ' ' + (fm._text || '').toLowerCase();
    const has = (re) => re.test(hay);
    const hasMeta = (re) => re.test(metaHay);
    const isAr = fm.lang === 'ar';
    const topics = [];
    const topicMap = [
      [/dialux|lighting calculation|photometric|lux|uniformity|حساب|حسابات|لوكس|ضوئي|فوتومتري/, ['Lighting calculations and photometric design', 'حسابات الإضاءة والتصميم الضوئي']],
      [/saso|saber|g-mark|ecas|esma|moiat|gso|certification|compliance|شهاد|سابر|امتثال|جمرك|مطابق/, ['GCC lighting certification and customs compliance', 'شهادات الإضاءة الخليجية والامتثال الجمركي']],
      [/hotel|hospitality|resort|mock-up|فندق|فنادق|ضيافة|غرفة|منتجع/, ['Hospitality and hotel lighting', 'إضاءة الضيافة والفنادق']],
      [/mosque|islamic|مسجد|مساجد|إسلام/, ['Mosque and Islamic architectural lighting', 'إضاءة المساجد والعمارة الإسلامية']],
      [/sustainab|leed|qsas|estidama|energy efficien|استدام|مستدام|طاقة|كفاءة|بيئ/, ['Sustainable lighting design', 'تصميم الإضاءة المستدامة']],
      [/outdoor|landscape|facade|wall wash|bollard|in-ground|pool|خارجي|حدائق|واجه|لاندسكيب|مسبح|حديقة/, ['Outdoor, facade and landscape lighting', 'الإضاءة الخارجية والواجهات وتنسيق الحدائق']],
      [/chandelier|pendant|decorative|ثريا|ثريات|معلق|زخرفي|ديكور/, ['Chandeliers and decorative lighting', 'الثريات والإضاءة الزخرفية']],
      [/downlight|spotlight|track|linear|cove|wall.step|كشاف|كشافات|مدمج|مسار|خطي|كوف|جدار|سبوت/, ['Architectural luminaire selection', 'اختيار التركيبات المعمارية']],
      [/cri|cct|ugr|glare|colour rendering|color rendering|وهج|تجسيد|ألوان|لون/, ['Light quality: CRI, CCT and UGR', 'جودة الضوء: CRI وCCT وUGR']],
      [/cost|budget|quotation|price|value engineering|تكلفة|ميزانية|سعر|عرض سعر|توفير/, ['Lighting cost and specification budgeting', 'تكلفة الإضاءة وميزانية المواصفات']],
      [/restaurant|cafe|café|f&b|retail|office|مطعم|مقهى|كافيه|تجزئة|مكتب|تجاري/, ['Commercial and F&B lighting', 'إضاءة التجاري والأغذية والمشروبات']],
    ];
    for (const [re, names] of topicMap) if (hasMeta(re) && topics.length < 5) topics.push(isAr ? names[1] : names[0]);
    if (!topics.length) topics.push(isAr ? 'الإضاءة المعمارية' : (fm.articleSection || 'Architectural lighting'));
    if (topics.length) article.about = topics.map(name => ({ '@type': 'Thing', name }));

    const mentions = [];
    const stdMap = [
      [/saso 2902/, 'SASO 2902:2018'],
      [/\bsaber\b/, 'SABER'],
      [/g-mark|\bgso\b/, 'G-Mark (GSO)'],
      [/\becas\b|\besma\b|\bmoiat\b/, 'UAE ECAS / ESMA'],
      [/iec 60598|\bcb\b/, 'IEC 60598'],
      [/lm-79/, 'IES LM-79'],
      [/lm-80|tm-21/, 'IES LM-80 / TM-21'],
      [/\bip6[0-9]\b|\bip[2-6][0-9]\b|ingress protection/, 'IEC 60529 (IP rating)'],
      [/ik0[0-9]|ik1[0-9]/, 'IEC 62262 (IK rating)'],
      [/dialux/, 'DIALux evo'],
      [/dali/, 'DALI-2'],
      [/leed/, 'LEED'],
      [/qsas/, 'QSAS'],
      [/estidama/, 'Estidama'],
    ];
    for (const [re, name] of stdMap) if (has(re) && !mentions.includes(name)) mentions.push(name);
    if (mentions.length) article.mentions = mentions.map(name => ({ '@type': 'Thing', name }));

    const citeMap = {
      'SASO 2902:2018': { '@type': 'CreativeWork', name: 'SASO 2902:2018 — Energy efficiency requirements for lighting products', url: 'https://www.saso.gov.sa' },
      'SABER': { '@type': 'CreativeWork', name: 'SABER — Saudi product conformity platform', url: 'https://saber.sa' },
      'G-Mark (GSO)': { '@type': 'CreativeWork', name: 'GSO Gulf Conformity Mark (G-Mark)', url: 'https://www.gso.org.sa' },
      'UAE ECAS / ESMA': { '@type': 'CreativeWork', name: 'UAE MOIAT ECAS registration', url: 'https://www.moiat.gov.ae' },
      'IEC 60598': { '@type': 'CreativeWork', name: 'IEC 60598-1 — Luminaires: general requirements and tests', url: 'https://www.iec.ch' },
      'IES LM-79': { '@type': 'CreativeWork', name: 'IES LM-79-19 — Electrical and photometric measurements of SSL products', url: 'https://www.ies.org/standards/' },
      'IES LM-80 / TM-21': { '@type': 'CreativeWork', name: 'IES LM-80-20 and TM-21 — Lumen maintenance and lifetime projection', url: 'https://www.ies.org/standards/' },
      'IEC 60529 (IP rating)': { '@type': 'CreativeWork', name: 'IEC 60529 — Degrees of protection provided by enclosures (IP code)', url: 'https://www.iec.ch' },
      'IEC 62262 (IK rating)': { '@type': 'CreativeWork', name: 'IEC 62262 — Degrees of protection against external mechanical impacts (IK code)', url: 'https://www.iec.ch' },
      'DIALux evo': { '@type': 'CreativeWork', name: 'DIALux evo lighting design software', url: 'https://www.dialux.com' },
      'DALI-2': { '@type': 'CreativeWork', name: 'DALI-2 / IEC 62386', url: 'https://www.dali-alliance.org' },
      'LEED': { '@type': 'CreativeWork', name: 'LEED green building certification', url: 'https://www.usgbc.org/leed' },
      'QSAS': { '@type': 'CreativeWork', name: 'Qatar Sustainability Assessment System (QSAS)', url: 'https://www.gord.qa' },
      'Estidama': { '@type': 'CreativeWork', name: 'Estidama Pearl Rating System (Abu Dhabi)', url: 'https://www.dmt.gov.ae' },
    };
    const cites = mentions.map(m => citeMap[m]).filter(Boolean);
    if (cites.length) article.citation = cites;

    article.speakable = {
      '@type': 'SpeakableSpecification',
      cssSelector: ['.article-decision-value', '.faq-item p', 'h1'],
    };
    article.isPartOf = isAr
      ? {
          '@type': 'Blog',
          '@id': SITE_BASE + 'blog/index-ar#blog',
          name: 'رؤى ياكين للإضاءة',
          url: SITE_BASE + 'blog/index-ar',
          inLanguage: 'ar',
        }
      : {
          '@type': 'Blog',
          '@id': SITE_BASE + 'blog#blog',
          name: 'Yakeen Lighting Insights',
          url: SITE_BASE + 'blog',
          inLanguage: 'en',
        };
    const wc = (fm._text || '').split(/\s+/).filter(w => /[\u0600-\u06FFA-Za-z0-9]/.test(w)).length;
    if (wc > 50) article.wordCount = wc;

    schemas.push(article);

    // Blog GeoShape — opt-in via front-matter countryCode.
    // When an article focuses on a specific GCC market, emit a lightweight
    // Service+GeoShape so AI engines know which country the content covers.
    // Same GCC_GEO lookup as country pages (ISO alpha-2 keys, language-agnostic).
    if (fm.countryCode) {
      const BLOG_GEO = {
        SA: { lat: 23.8859, lng: 45.0792 },
        AE: { lat: 24.4539, lng: 54.3773 },
        QA: { lat: 25.3548, lng: 51.1839 },
        KW: { lat: 29.3759, lng: 47.9774 },
        OM: { lat: 20.5937, lng: 55.9754 },
        BH: { lat: 26.0667, lng: 50.5577 },
      };
      const geoCoord = BLOG_GEO[fm.countryCode];
      if (geoCoord) {
        schemas.push({
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: fm.title,
          description: fm.description,
          url: fm.canonical,
          provider: {
            '@type': 'Organization',
            name: 'Yakeen Lighting',
            url: SITE_BASE,
          },
          areaServed: [{
            '@type': 'GeoShape',
            circle: `${geoCoord.lat}, ${geoCoord.lng} 300000`,
          }],
          serviceType: 'Lighting Certification Guidance',
        });
      }
    }
  }

  // Product pages use Service schema — Yakeen sells custom lighting engineering
  // services, not off-the-shelf retail products. Service schema avoids
  // price/availability/review requirements that don't apply to B2B custom work.
  if (type === 'product') {
    const service = {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': fm.canonical + '#service',
      name: fm.productName || fm.title,
      description: fm.description,
      image: absUrl(fm.ogImage),
      url: fm.canonical,
      serviceType: 'Custom Architectural Lighting',
      provider: {
        '@type': 'Organization',
        name: 'Yakeen Lighting',
        url: SITE_BASE,
        areaServed: ['Saudi Arabia', 'UAE', 'Qatar', 'Kuwait', 'Oman', 'Bahrain'],
        // Machine-readable statement of what the company can engineer. This is
        // what answer engines extract when asked "can they make X?" — it must
        // stay aligned with the capability list in /llms.txt.
        knowsAbout: [
          'Custom architectural lighting',
          'Recessed downlights',
          'Track and spotlight systems',
          'Magnetic track lighting',
          'Linear and cove lighting',
          'Wall washers and wall grazing',
          'Wall and step lights',
          'Surface and ceiling fixtures',
          'Facade lighting',
          'In-ground uplights',
          'Projectors',
          'Bollards and post-top lighting',
          'Landscape lighting',
          'Underwater and pool lighting',
          'Custom chandeliers',
          'Islamic geometric lighting',
          'Crystal chandeliers',
          'Wrought brass and copper lighting',
          'Retail accent lighting',
          'Office linear lighting',
          'Panel lighting',
        ],
      },
      areaServed: ['Saudi Arabia', 'UAE', 'Qatar', 'Kuwait', 'Oman', 'Bahrain'],
      hasCertification: [
        'SASO 2902 energy efficiency certification held at factory level',
        'G-Mark conformity held at factory level',
        'CE marking (LVD + EMC)',
      ],
      isRelatedTo: [
        { '@type': 'Service', name: 'Lighting Specification Support' },
        { '@type': 'Service', name: 'Photometric Design' },
        { '@type': 'Service', name: 'Custom Engineering' },
        { '@type': 'Service', name: 'SASO / G-Mark Certification Assistance' },
      ],
    };

    const props = [];
    const specMap = {
      criValue: ['Color Rendering Index (CRI)', 'Ra'],
      r9Value: ['R9 Red Rendering', ''],
      ugrValue: ['Unified Glare Rating (UGR)', ''],
      wattage: ['Power Consumption', 'W'],
      lumens: ['Luminous Flux', 'lm'],
      efficacy: ['Luminous Efficacy', 'lm/W'],
      beamAngle: ['Beam Angle', '°'],
      ipRating: ['Ingress Protection Rating', ''],
      dimmingProtocols: ['Dimming Protocols', ''],
      colorTemp: ['Color Temperature', 'K'],
      warrantyYears: ['Warranty Period', 'years'],
      lifespanHours: ['Rated Lifespan (L70)', 'hours'],
      testingStandards: ['Testing Standards', ''],
      // Model-level pages (SKU pages) describe the physical build, not only the
      // light output — an answer engine asked "what cutout does it need" has to
      // find that in structured data, not infer it from prose.
      cutout: ['Cut-out Diameter', ''],
      fixtureSize: ['Fixture Dimensions', ''],
      opticType: ['Optical System', ''],
      driverType: ['Driver Type', ''],
    };

    for (const [key, [name, unit]] of Object.entries(specMap)) {
      if (fm[key]) {
        props.push({
          '@type': 'PropertyValue',
          name,
          value: fm[key],
          unitText: unit,
        });
      }
    }

    if (props.length > 0) service.additionalProperty = props;
    schemas.push(service);

    // Product entity — lets AI answer model-level questions ("who makes
    // UGR<19 anti-glare downlights certified to SASO 2902"). Only emitted for
    // actual fixture families (pages that declare productName); the /products/
    // hub is a category listing and must not become a Product entity.
    // No price/offers are declared because every fixture is engineered to spec.
    if (fm.productName) {
      const skuSlug = (fm.canonical || '')
      .replace(/^https?:\/\/[^/]+/, '')
      .replace(/\/$/, '')
      .split('/')
      .filter(Boolean)
      .pop() || 'lighting';
    const product = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': fm.canonical + '#product',
      name: fm.productName || fm.title,
      description: fm.description,
      image: absUrl(fm.ogImage),
      url: fm.canonical,
      sku: 'YK-' + skuSlug.toUpperCase().replace(/[^A-Z0-9]+/g, '-'),
      category: 'Architectural Lighting Fixtures',
      brand: { '@type': 'Brand', name: 'Yakeen Lighting' },
      audience: {
        '@type': 'BusinessAudience',
        audienceType: 'Architects, lighting designers, MEP consultants and contractors in the GCC',
      },
      hasCertification: [
        'SASO 2902 Energy Efficiency Certified',
        'GCC G-Mark Conformity',
      ],
    };
    if (props.length > 0) product.additionalProperty = props;

    // A SKU page names its own model code and points back at the family entity,
    // so a model-level answer ("YK-DL-075-10") resolves to the family page's
    // Product instead of becoming an orphan entity that competes with it.
    if (fm.sku) {
      product.sku = fm.sku;
      product.model = fm.sku;
    }
    // 只保留 @id 引用，不写 @type：带 @type 的空对象会被 Google 当成
    // 缺 name/image 的 Product 实体，触发「产品摘要」严重错误（2026-12-29 GSC 报告）。
    if (fm.familyUrl) {
      product.isVariantOf = { '@id': fm.familyUrl + '#product' };
    }
    schemas.push(product);

    // Model-level entities. A category-only Product ("Architectural COB Downlights")
    // gives an AI nothing concrete to cite, so it substitutes another brand's
    // catalogue entry. Each reference platform is therefore published as its own
    // Product nested under the family via isVariantOf — the same physical fixture,
    // still priced per project (no offers, no price).
    // Arabic pages stay variant-free until the Arabic platform table ships, so
    // the structured data never describes models that are not visible on that page.
    if (fm.lang !== 'ar') {
      for (const variant of buildPlatformVariants(fm.canonical)) {
        // Google 要求 Product 必须带 image，否则「产品摘要」报错（门禁第 8 条）。
        // 变体沿用所属系列的页面主图，不另造图。
        if (!variant.image) variant.image = absUrl(fm.ogImage);
        schemas.push(variant);
      }
    }
    }
  }

  // Service schema (solutions pages)
  if (type === 'service') {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: fm.serviceName || fm.title,
      description: fm.description,
      provider: { '@type': 'Organization', name: 'Yakeen Lighting' },
      areaServed: ['Saudi Arabia', 'UAE', 'Qatar', 'Kuwait', 'Oman', 'Bahrain'],
    });
  }

  // Country / Market page schema — coverage signals for AI crawlers.
  // Deliberately a Service, not a LocalBusiness: Yakeen has no office or
  // entity in the GCC, so a LocalBusiness with a GCC address would state
  // something untrue. Coverage is expressed via areaServed + provider + geo.
  if (type === 'country') {
    // GCC country center coordinates — used for geoShape so Google and AI
    // engines can map which physical markets we cover. Lat/long are the
    // approximate geographic center of each country for a 300km service radius.
    // Lookup by countryCode (ISO 3166-1 alpha-2) so both EN and AR pages find
    // the same coordinates regardless of language.
    const GCC_GEO = {
      SA: { lat: 23.8859, lng: 45.0792 },
      AE: { lat: 24.4539, lng: 54.3773 },
      QA: { lat: 25.3548, lng: 51.1839 },
      KW: { lat: 29.3759, lng: 47.9774 },
      OM: { lat: 20.5937, lng: 55.9754 },
      BH: { lat: 26.0667, lng: 50.5577 },
    };
    const countryName = fm.countryName || '';
    const geoCoord = GCC_GEO[fm.countryCode || ''];
    const service = {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: `Yakeen Lighting — ${countryName || fm.title}`,
      description: fm.description,
      url: fm.canonical,
      image: absUrl(fm.ogImage),
      areaServed: countryName ? [{ '@type': 'Country', name: countryName }] : [],
      provider: {
        '@type': 'Organization',
        name: 'Yakeen Lighting',
        url: 'https://www.yakeenlighting.com',
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Taiyuan',
          addressRegion: 'Shanxi',
          addressCountry: 'CN',
        },
        // Service-area geo polygon — tells Google "this provider covers
        // GCC country X" without inventing a physical GCC office address.
        // One circle per country center, 300km radius covers major cities.
        areaServed: countryName && geoCoord ? [{
          '@type': 'GeoShape',
          circle: `${geoCoord.lat}, ${geoCoord.lng} 300000`,
        }] : [],
      },
    };

    if (fm.certifications) {
      service.hasOfferCatalog = {
        '@type': 'OfferCatalog',
        name: `Specification-Grade Lighting — ${fm.countryName || ''}`,
        itemListElement: fm.certifications.split(',').map(c => ({
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: c.trim() + ' Certified Lighting',
          },
        })),
      };
    }

    // Service type for lighting design, supply and controls
    service.hasOfferCatalog = service.hasOfferCatalog || {
      '@type': 'OfferCatalog',
      name: 'Lighting Design & Supply',
      itemListElement: [
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Architectural Lighting Design' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Lighting Supply & Specification' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Lighting Control Systems' } },
      ],
    };

    schemas.push(service);
  }

  // FAQ schema (opt-in via front-matter faq: true). Skipped when the page
  // already provides its own extractable FAQ section (hasOwnFaq), so two
  // competing FAQPage schemas are never emitted for the same URL.
  if (fm.faq === true && !fm.hasOwnFaq) {
    const faqSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'What makes Yakeen Lighting different from other lighting companies?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yakeen Lighting specializes in specification-grade architectural lighting. We engineer and quality-control premium fixtures through our vetted production partners, with SASO, G-Mark, and CE certification support. 48-hour specification reviews, 5-year warranty, and samples available before you commit.',
          },
        },
        {
          '@type': 'Question',
          name: 'Can you engineer fixtures to our project specification?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes — that\'s our core engineering capability. Send us your specification or lighting design intent, and our engineering team will deliver fixtures built to exactly those parameters. We handle optical design (beam angles from 10° to 120°, CRI 80/90/95/98, UGR<19 anti-glare), mechanical engineering (precision sizes, housings, RAL color matching), and control specification (DALI/0-10V/TRIAC dimming, smart controls, emergency backup). Every fixture comes with full photometric data.',
          },
        },
        {
          '@type': 'Question',
          name: 'Are your products certified for Saudi Arabia and the Middle East?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes, our core product lines are fully SASO 2902 energy efficiency certified and GCC G-Mark certified. We also provide full SABER/IECEE registration support, MOIAT/ECAS compliance for UAE, and complete documentation packages for smooth customs clearance across all GCC countries.',
          },
        },
        {
          '@type': 'Question',
          name: 'What\'s the minimum project size?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'There\'s no strict minimum for specification-grade engineered fixtures. We work with projects of all sizes — from boutique retail fit-outs to large-scale hospitality developments. We specify and price for 5 units or 5,000 units. Every project gets the same engineering attention and quality control.',
          },
        },
        {
          '@type': 'Question',
          name: 'How long does an engineered lighting project take?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Typical timeline: 48 hours for proposal and quotation, 7-10 days for engineered sample development, 20-30 days for mass production, and 15-25 days for sea freight. Rush options are available for urgent projects. We provide full QC and certification documentation before shipment.',
          },
        },
        {
          '@type': 'Question',
          name: 'What is specification-grade LED lighting?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Specification-grade LED lighting refers to commercial and architectural luminaires engineered to meet precise performance criteria for professional projects. Spec-grade fixtures have verified photometric data (IES files), controlled color consistency (MacAdam 3-step), documented driver performance, LM-80 validated thermal management, and published efficiency ratings. They are used by architects, lighting designers, and MEP engineers who need to write fixtures into construction specifications with performance guarantees.',
          },
        },
        {
          '@type': 'Question',
          name: 'What is the difference between commercial grade and specification grade lighting?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Commercial-grade lighting is built for basic commercial use with acceptable performance. Specification-grade lighting is a higher tier designed for architectural specification — it includes full IES photometric testing reports, tighter color tolerances, better optical control (UGR ratings, precise beam angles), 5+ year warranties, premium drivers (Philips Xitanium, Tridonic), and complete submittal documentation. Spec-grade fixtures can be written into project specifications with performance guarantees.',
          },
        },
        {
          '@type': 'Question',
          name: 'What is SASO 2902 certification for LED lighting?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'SASO 2902 is the Saudi Standards, Metrology and Quality Organization\'s energy efficiency certification program for lighting products sold in Saudi Arabia. It sets minimum efficacy (lumens per watt) requirements for LED lamps and luminaires. Products must be tested by an accredited laboratory and registered through the SABER platform to obtain a Certificate of Conformity before customs clearance. SASO 2902 covers both energy performance and IEC 60598-1 safety requirements.',
          },
        },
        {
          '@type': 'Question',
          name: 'What is G-Mark certification for lighting products?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'G-Mark (Gulf Conformity Mark) is a regional certification mark indicating that a product meets Gulf Standardization Organization (GSO) technical requirements. For LED lighting, G-Mark demonstrates compliance with Gulf safety and performance standards. It simplifies market access across all six GCC countries (Saudi Arabia, UAE, Qatar, Kuwait, Oman, Bahrain) and is increasingly required for government and large-scale commercial tenders.',
          },
        },
        {
          '@type': 'Question',
          name: 'What does UGR less than 19 mean?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'UGR (Unified Glare Rating) is a standardized measure of discomfort glare from interior luminaires. UGR < 19 means the fixture produces low enough glare for general office environments where people work at screens and on documents. Achieving UGR < 19 requires deep-recessed optics, louvers, or specific lens designs. It is the standard glare requirement for open-plan offices, meeting rooms, and educational spaces.',
          },
        },
      ],
    };
    // Arabic pages get the Arabic Q&A set (mirrors the visible Arabic FAQ section)
    if (fm.lang === 'ar') faqSchema.mainEntity = ARABIC_FAQ_MAIN_ENTITY;
    schemas.push(faqSchema);
  }

  if (schemas.length === 0) return '';

  return schemas.map(s =>
    `<script type="application/ld+json">${JSON.stringify(s)}</script>`
  ).join('\n');
}

// ─── BreadcrumbList schema builder ───
// Builds a breadcrumb JSON-LD from an array of [{name, url}] items
function buildBreadcrumbSchema(items, canonical) {
  const listItems = items.map((item, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: item.name,
    item: item.url || (i === items.length - 1 ? canonical : undefined),
  }));

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    '@id': canonical + '#breadcrumb',
    itemListElement: listItems,
  };

  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

module.exports = { buildPageSchema, buildBreadcrumbSchema };

// ─── FAQPage schema auto-extractor ───
// Scans HTML content for an FAQ section and extracts Q&A pairs.
// Section discovery, in priority order:
//   1. <section> whose class contains "faq" (faq-section, local-faq-section, ...)
//   2. an .eyebrow / .section-label element whose text contains "FAQ"
//   3. a heading (h2/h3) containing "FAQ" or "Frequently Asked"
// Questions may be marked up as h3 OR h4 (site uses both patterns).
// Returns an HTML string with the FAQPage JSON-LD script tag, or '' if no FAQ found.

// Locates the FAQ block on a page. Shared with the publish gate so the gate
// measures exactly the region the schema is built from.
function findFaqSection(html) {
  let faqSection = '';

  // Strategy 1: section with faq in its class
  const sectionMatch = html.match(/<section[^>]*class="[^"]*faq[^"]*"[^>]*>/i);
  if (sectionMatch) {
    const start = sectionMatch.index + sectionMatch[0].length;
    const end = html.indexOf('</section>', start);
    if (end !== -1) faqSection = html.slice(start, end);
  }

  // Strategy 2: eyebrow/section-label text containing "FAQ" or the Arabic equivalent
  if (!faqSection) {
    const labelMatch = html.match(/<(?:div|span)[^>]*class="(?:eyebrow|section-label)"[^>]*>\s*[^<]*(?:FAQ|Frequently Asked|الأسئلة الشائعة|الأسئلة المتكررة|أسئلة شائعة)[^<]*<\s*\/(?:div|span)>/i);
    if (labelMatch) {
      const start = labelMatch.index + labelMatch[0].length;
      const end = html.indexOf('</section>', start);
      if (end !== -1) faqSection = html.slice(start, end);
    }
  }

  // Strategy 3: heading containing "FAQ" / "Frequently Asked" (legacy pattern)
  if (!faqSection) {
    const faqHeadingRegex = /<h[23][^>]*>\s*.*?(FAQ|Frequently Asked Questions|Frequently Asked|الأسئلة الشائعة|أسئلة شائعة).*?<\/h[23]>/i;
    const faqMatch = html.match(faqHeadingRegex);
    if (faqMatch) {
      const start = faqMatch.index + faqMatch[0].length;
      // Stop at the earliest plausible boundary so trailing blocks (CTA, related
      // links) are not mistaken for Q&A pairs.
      const boundaries = ['</section>', '</article>', 'class="article-cta"']
        .map(marker => html.indexOf(marker, start))
        .filter(idx => idx !== -1);
      const end = boundaries.length ? Math.min(...boundaries) : -1;
      faqSection = html.slice(start, end !== -1 ? end : undefined);
    }
  }

  return faqSection;
}

// Collects every visible Q&A pair in the FAQ block, in page order, without
// de-duplication or capping. The publish gate compares this count against the
// FAQPage entity count, so two identical questions on a page surface as a
// mismatch instead of being silently collapsed by the schema.
function collectFaqPairs(html) {
  if (!html) return [];
  const faqSection = findFaqSection(html);
  if (!faqSection) return [];

  const qaPairs = [];
  const clean = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const addPair = (q, a) => {
    const question = clean(q);
    const answer = clean(a);
    if (!question || !answer || answer.length <= 20) return;
    qaPairs.push({ question, answer });
  };

  // h3 or h4 questions followed by <p> answers
  const qaRegex = /<(h[34])[^>]*>([\s\S]*?)<\/h[34]>\s*(<p[\s\S]*?<\/p>)/g;
  let match;
  while ((match = qaRegex.exec(faqSection)) !== null) {
    addPair(match[2], match[3]);
  }

  // Pattern: <div class="faq-item"><div class="faq-question">Q</div><div class="faq-answer">A</div></div>
  // Used by the hub FAQ pages (faq.html / faq-ar.html) and a few blog posts.
  const faqDivRegex = /<div[^>]*class="faq-question"[^>]*>([\s\S]*?)<\/div>\s*<div[^>]*class="faq-answer"[^>]*>([\s\S]*?)<\/div>/g;
  while ((match = faqDivRegex.exec(faqSection)) !== null) {
    addPair(match[1], match[2]);
  }

  // Fallback pattern: <details><summary>Q</summary><p>A</p></details>
  if (qaPairs.length < 2) {
    const detailsRegex = /<summary[^>]*>([\s\S]*?)<\/summary>\s*(?:<div[^>]*>\s*)?(<p[\s\S]*?<\/p>)/g;
    while ((match = detailsRegex.exec(faqSection)) !== null) {
      addPair(match[1], match[2]);
    }
  }

  // Fallback pattern: accordion buttons (<button ...><span>Q</span></button> ... <p>A</p>)
  if (qaPairs.length < 2) {
    const accordionRegex = /<button[^>]*class="[^"]*accordion-header[^"]*"[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>[\s\S]*?<\/button>[\s\S]*?(<p[\s\S]*?<\/p>)/g;
    while ((match = accordionRegex.exec(faqSection)) !== null) {
      addPair(match[1], match[2]);
    }
  }

  return qaPairs;
}

function extractFaqSchema(html, canonical) {
  if (!html) return '';

  const rawPairs = collectFaqPairs(html);
  if (!rawPairs.length) return '';

  // De-duplicate and cap. Cap raised from 10 to 60: the hub FAQ pages carry
  // 34 Q&As each, and a silent 10-pair cap dropped visible answers from the
  // FAQPage schema (visible/schema mismatch). Keep schema in lockstep with page.
  const MAX_FAQ_PAIRS = 60;
  const qaPairs = [];
  const seenQuestions = new Set();
  for (const pair of rawPairs) {
    if (qaPairs.length >= MAX_FAQ_PAIRS) break;
    if (seenQuestions.has(pair.question)) continue;
    seenQuestions.add(pair.question);
    qaPairs.push(pair);
  }

  if (qaPairs.length < 2) return ''; // Need at least 2 Q&A for a valid FAQPage

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': canonical + '#faq',
    mainEntity: qaPairs.map(qa => ({
      '@type': 'Question',
      name: qa.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: qa.answer,
      },
    })),
  };

  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

// ─── Market certification schema ───
// Market pages state the GCC compliance route in prose only. When an answer engine
// extracts "which certifications apply in Saudi Arabia", it had nothing structured
// to quote, so the claim was only as reliable as the paragraph it sat in.
const MARKET_CERTS = {
  'saudi-arabia': ['SASO 2902', 'SABER product registration', 'G-Mark (GCC)'],
  uae: ['MOIAT ECAS', 'G-Mark (GCC)'],
  qatar: ['G-Mark (GCC)'],
  kuwait: ['KUCAS', 'G-Mark (GCC)'],
  oman: ['G-Mark (GCC)'],
  bahrain: ['G-Mark (GCC)'],
};

function buildMarketCertificationSchema(relPath, canonical, declared) {
  const norm = relPath.replace(/\\/g, '/');
  const m = norm.match(/^markets\/([a-z-]+?)(-ar)?\.html$/);
  if (!m) return '';

  // Prefer what the page declares in front-matter (`certifications:`) so the
  // structured data and the visible text cannot disagree; fall back to the table.
  const source = declared ? String(declared).split(',') : (MARKET_CERTS[m[1]] || []);
  const certs = source.map((s) => s.trim()).filter(Boolean);
  if (!certs.length) return '';

  const graph = certs.map((name, i) => ({
    '@type': 'Certification',
    '@id': `${canonical}#certification-${i + 1}`,
    name,
    description: 'Held at factory level for the product families supplied, and applied per order.',
  }));

  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`;
}

// ─── Representative image for product and market pages ───
// Article pages already carry an ImageObject via buildPageSchema. Product and
// market pages had none, so their hero image was only ever a CSS background or
// a bare <img> — nothing an image-aware answer engine could quote.
function buildPageImageSchema(fm, canonical) {
  if (!fm || !fm.ogImage) return '';
  if (fm.type !== 'product' && fm.type !== 'country') return '';

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    '@id': canonical + '#primaryimage',
    contentUrl: fm.ogImage,
    url: fm.ogImage,
    name: fm.title || undefined,
    caption: fm.description || undefined,
    representativeOfPage: true,
  };

  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

module.exports = { buildPageSchema, buildBreadcrumbSchema, extractFaqSchema, buildMarketCertificationSchema, buildPageImageSchema, findFaqSection, collectFaqPairs };
