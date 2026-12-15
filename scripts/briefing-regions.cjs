"use strict";

/**
 * Shared regional briefing configuration for KIN THE USA.
 * Used by build-columns.cjs, auto-publish-briefing.cjs, draft-column.cjs, and check.cjs.
 */

const NATIONAL_REGION = {
  id: "all",
  label: "미국 전역",
  shortLabel: "미국 전역",
  subtitle: "미주 한인 주요 소식 · 재외공관 흐름",
};

const REGIONAL_EDITIONS = [
  {
    id: "az",
    label: "아리조나",
    shortLabel: "아리조나",
    subtitle: "피닉스 · 스코츠데일 · 챈들러 · 투손",
    focusPrompt:
      "아리조나(피닉스·스코츠데일·챈들러·템피·메사·길버트·투손 등) 거주 한인 실생활에 직접 관련된 소식(날씨·폭염/한파·도로/교통·주택/세금·주정부 정책·TSMC/반도체/데이터센터 등 지역 경제·안전·한인사회)",
    koreanQuery:
      '(애리조나 OR 아리조나 OR 피닉스 OR 스코츠데일 OR 챈들러 OR 투손) -다이아몬드백스 -캑터스리그 -MLB -NBA -선즈 -카디널스',
    koreanMediaQuery:
      '(site:koreatimes.com OR site:koreadaily.com OR site:radiokorea.com OR site:arizonakorean.com) (애리조나 OR 아리조나 OR 피닉스 OR 투손)',
    koreanTitleMatch:
      /애리조나|아리조나|피닉스(?!핀)|스코츠데일|챈들러|템피|메사|길버트|투손|세도나|글렌데일|Arizona|Phoenix|Tucson|Scottsdale/i,
    koreanExclude:
      /다이아몬드백스|선즈|카디널스|캑터스리그|드래프트|유망주|오타니|홈런|타율|NBA|MLB|NFL|상무\s*피닉스|핸드볼|솔라나|피닉스핀|선물\s*남은\s*계약/i,
    localEnglishSites: [
      { domain: "azfamily.com", name: "AZ Family" },
      { domain: "abc15.com", name: "ABC15 Arizona" },
      { domain: "azcentral.com", name: "Arizona Republic" },
      { domain: "fox10phoenix.com", name: "FOX 10 Phoenix" },
    ],
  },
  {
    id: "socal",
    label: "남가주",
    shortLabel: "남가주",
    subtitle: "LA · 오렌지카운티 · 어바인 · 샌디에이고",
    focusPrompt:
      "남가주(LA·코리아타운·오렌지카운티·어바인·풀러튼·부에나파크·토런스·샌디에이고 등) 거주 한인 실생활에 직접 관련된 소식(한인사회·주LA 총영사관·치안/안전·교통/날씨·주택/렌트·캘리포니아/LA 시 정책·지역 경제)",
    koreanQuery:
      '(남가주 OR 로스앤젤레스 OR "LA " OR 오렌지카운티 OR 어바인 OR 풀러튼 OR 코리아타운 OR 샌디에이고) -다저스 -레이커스 -클리퍼스 -손흥민 -오타니 -요리스',
    koreanMediaQuery:
      '(site:radiokorea.com OR site:koreadaily.com OR site:koreatimes.com) (남가주 OR LA OR 로스앤젤레스 OR 오렌지카운티 OR 어바인 OR 샌디에이고 OR 캘리포니아 OR 가주)',
    koreanTitleMatch:
      /남가주|(?<![A-Za-z])LA(?![A-Za-z])|로스앤젤레스|오렌지카운티|(?<![A-Za-z])OC(?![A-Za-z])|어바인|풀러튼|부에나파크|토런스|글렌데일|패서디나|샌디에이고|코리아타운|한인타운|캘리포니아|가주|Los Angeles|SoCal|Orange County|San Diego/i,
    koreanExclude:
      /다저스|레이커스|클리퍼스|손흥민|요리스|오타니|에인절스|파드리스|NBA|MLB|MLS|NFL|축구|야구|농구|골드글러브|경기\s*결과|하이라이트|All Football|HelloKTown/i,
    localEnglishSites: [
      { domain: "latimes.com", name: "LA Times" },
      { domain: "abc7.com", name: "ABC7 LA" },
      { domain: "ktla.com", name: "KTLA 5" },
      { domain: "nbclosangeles.com", name: "NBC4 LA" },
    ],
  },
  {
    id: "norcal",
    label: "북가주",
    shortLabel: "북가주",
    subtitle: "샌프란시스코 · 실리콘밸리 · 산호세 · 베이지역",
    focusPrompt:
      "북가주(샌프란시스코·실리콘밸리·산호세·베이지역·오클랜드·새크라멘토·산타클라라·프리몬트 등) 거주 한인 실생활에 직접 관련된 소식(한인사회·주SF 총영사관·베이지역 교통/날씨/치안·주택/생활비·실리콘밸리 고용/테크·캘리포니아 정책)",
    koreanQuery:
      '(북가주 OR 샌프란시스코 OR 실리콘밸리 OR 산호세 OR 베이지역 OR 오클랜드 OR 새크라멘토) -워리어스 -자이언츠 -이정후 -49ers -NBA -MLB',
    koreanMediaQuery:
      '(site:koreatimes.com OR site:koreadaily.com OR site:sfkorean.com OR site:radiokorea.com) (북가주 OR 샌프란시스코 OR 실리콘밸리 OR 산호세 OR 베이지역 OR 오클랜드 OR 새크라멘토)',
    koreanTitleMatch:
      /북가주|샌프란시스코|실리콘밸리|산호세|베이지역|오클랜드|새크라멘토|산타클라라|프리몬트|팔로알토|쿠퍼티노|버클리|San Francisco|Bay Area|San Jose|Silicon Valley|Oakland/i,
    koreanExclude:
      /워리어스|자이언츠|이정후|49ers|포티나이너스|샤크스|벼룩시장|팝니다|구인|렌트\/하숙|NBA|MLB|NFL|NHL/i,
    localEnglishSites: [
      { domain: "sfchronicle.com", name: "SF Chronicle" },
      { domain: "kron4.com", name: "KRON4" },
      { domain: "nbcbayarea.com", name: "NBC Bay Area" },
      { domain: "mercurynews.com", name: "Mercury News" },
    ],
  },
  {
    id: "tx",
    label: "텍사스",
    shortLabel: "텍사스",
    subtitle: "달라스 · 휴스턴 · 오스틴 · 캐롤튼",
    focusPrompt:
      "텍사스(달라스·포트워스·캐롤튼·플레이노·휴스턴·오스틴·샌안토니오 등) 거주 한인 실생활에 직접 관련된 소식(한인사회·주휴스턴 총영사관·주정부 세금/정책·전력/날씨/교통·삼성/테슬라/데이터센터 등 지역 경제·안전)",
    koreanQuery:
      '(텍사스 OR 달라스 OR 댈러스 OR 휴스턴 OR 캐롤튼 OR 플레이노 OR "텍사스 오스틴" OR "어스틴 텍사스") -"제인 오스틴" -매버릭스 -애스트로스 -레인저스 -카우보이스',
    koreanMediaQuery:
      '(site:koreatimes.com OR site:koreadaily.com OR site:newskorea.com OR site:koreapost.com OR site:radiokorea.com) (텍사스 OR 달라스 OR 댈러스 OR 휴스턴 OR 어스틴 OR 오스틴 OR 캐롤튼)',
    koreanTitleMatch:
      /텍사스|달라스|댈러스|휴스턴|어스틴|오스틴|캐롤튼|플레이노|포트워스|샌안토니오|프리스코|Texas|Dallas|Houston|Austin|Plano/i,
    koreanExclude:
      /제인\s*오스틴|매버릭스|애스트로스|레인저스|카우보이스|로키츠|스퍼스|다이너모|NBA|MLB|NFL|MLS|영화|소설|출간|경기\s*결과|하이라이트|All Football/i,
    localEnglishSites: [
      { domain: "wfaa.com", name: "WFAA Dallas" },
      { domain: "dallasnews.com", name: "Dallas Morning News" },
      { domain: "click2houston.com", name: "KPRC 2 Houston" },
      { domain: "kxan.com", name: "KXAN Austin" },
    ],
  },
  {
    id: "wa",
    label: "워싱턴주",
    shortLabel: "워싱턴주",
    subtitle: "시애틀 · 벨뷰 · 타코마 · 페더럴웨이",
    focusPrompt:
      "워싱턴주(시애틀·벨뷰·타코마·페더럴웨이·린우드·레드먼드·스노호미시 등, 워싱턴 D.C. 제외) 거주 한인 실생활에 직접 관련된 소식(한인사회·주시애틀 총영사관·날씨/폭설/교통·주정부 세금/보육/정책·아마존/애플/마이크로소프트 등 지역 고용 및 생활비)",
    koreanQuery:
      '(시애틀 OR 워싱턴주 OR 벨뷰 OR 타코마 OR 페더럴웨이 OR 린우드) -매리너스 -시호크스 -이치로 -점프볼 -"워싱턴 D.C"',
    koreanMediaQuery:
      '(site:seattlen.com OR site:joyseattle.com OR site:koreatimes.com OR site:koreadaily.com) (시애틀 OR 워싱턴주 OR 벨뷰 OR 타코마 OR 페더럴웨이 OR 린우드)',
    koreanTitleMatch:
      /시애틀|워싱턴주|벨뷰|타코마|페더럴웨이|린우드|레드먼드|커클랜드|에버렛|올림피아|스노퀄미|Seattle|Bellevue|Tacoma|Washington state|King County/i,
    koreanExclude:
      /매리너스|시호크스|크라켄|이치로|여준석|점프볼|결장|연승|워싱턴\s*D\.?C|백악관|NBA|MLB|NFL|NHL|동영상뉴스/i,
    localEnglishSites: [
      { domain: "seattletimes.com", name: "Seattle Times" },
      { domain: "king5.com", name: "KING 5 Seattle" },
      { domain: "komonews.com", name: "KOMO News" },
      { domain: "kiro7.com", name: "KIRO 7" },
    ],
  },
  {
    id: "ny-nj",
    label: "뉴저지·뉴욕",
    shortLabel: "뉴저지·뉴욕",
    subtitle: "뉴저지(포트리·팰팍) · 뉴욕시(맨해튼·플러싱)",
    focusPrompt:
      "뉴저지(포트리·팰리세이즈파크·버겐카운티·에디슨 등) 및 뉴욕시(맨해튼·퀸즈·플러싱·브루클린·롱아일랜드 등) 거주 한인 실생활에 직접 관련된 소식(한인사회·주뉴욕 총영사관·지하철/교통/통행료·치안/이민·주택/렌트·뉴욕시/뉴저지 주정부 정책·날씨). 단순 월가 증시 마감이나 국제 유가 시황은 제외하세요.",
    koreanQuery:
      '(뉴저지 OR 뉴욕시 OR 맨해튼 OR 플러싱 OR 포트리 OR 팰리세이즈파크 OR 버겐카운티 OR 퀸즈 OR 브루클린) -뉴욕증시 -뉴욕마감 -뉴욕유가 -뉴욕환율 -나스닥 -다우 -양키스 -메츠 -닉스',
    koreanMediaQuery:
      '(site:koreatimes.com OR site:koreadaily.com OR site:radiokorea.com) (뉴저지 OR 뉴욕시 OR 맨해튼 OR 플러싱 OR 포트리 OR 팰리세이즈파크 OR 버겐카운티 OR 퀸즈)',
    koreanTitleMatch:
      /뉴저지|뉴욕시|뉴욕\s*(?:지하철|경찰|시|주|한인|총영사관|교통|주택|학교|날씨|치안)|맨해튼|플러싱|포트리|팰리세이즈|팰팍|버겐|퀸즈|브루클린|롱아일랜드|스태튼|브롱스|New Jersey|N\.?J\.?|NYC|New York City|Manhattan|Queens|Brooklyn|Bergen/i,
    koreanExclude:
      /뉴욕증시|뉴욕마감|뉴욕유가|뉴욕환율|월가|나스닥|다우지수|S&P|양키스|메츠|닉스|네츠|자이언츠|제츠|레인저스|NBA|MLB|NFL|NHL/i,
    localEnglishSites: [
      { domain: "nj.com", name: "NJ.com" },
      { domain: "gothamist.com", name: "Gothamist" },
      { domain: "abc7ny.com", name: "ABC7 New York" },
      { domain: "nbcnewyork.com", name: "NBC New York" },
    ],
  },
  {
    id: "philly",
    label: "필라델피아",
    shortLabel: "필라델피아",
    subtitle: "필라델피아 · 몽고메리카운티 · 체리힐",
    focusPrompt:
      "필라델피아 및 인근 한인 밀집 지역(펜실베이니아 동남부·몽고메리카운티·랜스데일·블루벨·첼튼햄·남부 뉴저지 체리힐 등) 거주 한인 실생활에 직접 관련된 소식(한인사회·교통/SEPTA/주차·날씨·보건/안전·주택/세금·시/주정부 정책·지역 경제). 필라델피아 반도체지수나 프로 스포츠 소식은 제외하세요.",
    koreanQuery:
      '(필라델피아 OR 펜실베이니아 OR 펜실베니아 OR 몽고메리카운티 OR 체리힐) -반도체지수 -SOX -76ers -세븐티식서스 -필리스 -이글스 -플라이어스 -MLS -NBA',
    koreanMediaQuery:
      '(site:koreatimes.com OR site:koreadaily.com OR site:philakoreatimes.com OR site:radiokorea.com) (필라델피아 OR 펜실베이니아 OR 펜실베니아 OR 몽고메리 OR 체리힐)',
    koreanTitleMatch:
      /필라델피아|필리|펜실베이니아|펜실베니아|몽고메리|체리힐|랜스데일|블루벨|첼튼햄|SEPTA|Philadelphia|Philly|Pennsylvania|Montgomery County|Cherry Hill|South Jersey|Delco|Bucks County/i,
    koreanExclude:
      /반도체\s*지수|SOX|76ers|세븐티식서스|필리스|이글스|플라이어스|르브론|플레이오프|MLS|NBA|MLB|NFL|NHL|포스닥/i,
    localEnglishSites: [
      { domain: "inquirer.com", name: "Philadelphia Inquirer" },
      { domain: "6abc.com", name: "6abc Philadelphia" },
      { domain: "nbcphiladelphia.com", name: "NBC10 Philadelphia" },
      { domain: "whyy.org", name: "WHYY" },
    ],
  },
];

const ALL_REGIONS = [NATIONAL_REGION, ...REGIONAL_EDITIONS];

function getRegionById(id) {
  return ALL_REGIONS.find((r) => r.id === id) || null;
}

function getPublicRegionMeta() {
  return ALL_REGIONS.map((r) => ({
    id: r.id,
    label: r.label,
    shortLabel: r.shortLabel,
    subtitle: r.subtitle,
  }));
}

module.exports = {
  NATIONAL_REGION,
  REGIONAL_EDITIONS,
  ALL_REGIONS,
  getRegionById,
  getPublicRegionMeta,
};
