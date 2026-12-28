"""
How the jobs board labels a posting: the kind of work, the level, and the words about
security clearance and US citizenship. Imported by enrich_jobs.py; standard library only.

The rules are tables of plain phrases. To see why a job is filed where it is, read down
the table: the first line with a phrase that fits the title wins. In a phrase

    weld*           any ending: weld, welder, welding
    test engineer   whole words, any case; a hyphen counts as a space
    |               separates one phrase from the next

How a title is read (role_family):
  1. Foreign job words are turned into English (FOREIGN_WORDS), so one set of rules serves all.
  2. A title that names no job at all ("General Application") is not a job (NOT_A_JOB).
  3. The title is cut at its commas, dashes and brackets. What comes first is the job; what
     follows is usually the team. "Structural Welder, Ground Support Equipment" is a welder.
     So JOB_TABLE is tried on the first part, then on the next, then on the whole title.
  4. When the first part says "engineer", the later parts may only name an engineering field:
     "Process Engineer - Service Enablement" is not office work.
  5. LAST_RESORT holds words too weak to decide anything while a better one is there.
"""
import html
import re
from functools import lru_cache


def phrases(text):
    """'weld* | test engineer' -> one compiled pattern (see the module notes for the phrase rules)."""
    out = []
    for p in text.split("|"):
        p = " ".join(p.split())
        if not p:
            continue
        rx = re.escape(p).replace(r"\-", "~").replace(r"\ ", r"[\s\-]+").replace("~", r"[\s\-]?").replace(r"\*", r"[\w&]*")
        out.append(rx)
    return re.compile(r"(?<![\w&])(?:" + "|".join(out) + r")(?![\w&])", re.I)


# ── 1. Foreign job words ─────────────────────────────────────────────────────
# (foreign pattern, English). Applied in order, so longer words come before the shorter ones inside them.

FOREIGN_WORDS = [(re.compile(r"(?:(?<=\w)-)?(?:" + a + ")", re.I), " " + b + " ") for a, b in [
    # English first: names with commas inside them, which would otherwise be cut in two
    (r"environment(?:al)?,? health,? (?:and|&) safety", "ehs"), (r"assembly,? integration,? (?:and|&) test(?:ing)?", "ait"),
    # Japanese
    (r"システムズ?エンジニア", "systems engineer"), (r"ソフトウェア|ソフト開発|アプリケーション開発|フルスタック|バックエンド", "software"),
    (r"プログラムマネージャー", "program manager"), (r"プロジェクトマネジメント|プロジェクトマネージャー|プロジェクトスペシャリスト", "project manager"),
    (r"カスタマーエンジニア", "customer engineer"), (r"プロセスエンジニア", "process engineer"), (r"セキュリティエンジニア", "security engineer"),
    (r"プリセールス|セールス|事業開発|営業", "sales"), (r"ストラテジスト|経営企画|経営管理", "strategy"), (r"ガバメントリレーションズ|政府渉外", "government relations"),
    (r"データ分析", "data analyst"), (r"データプロダクション", "data"), (r"ハーネス", "harness electrical"), (r"治具", "tooling"),
    (r"経理|会計|アカウンティング", "accounting"), (r"調達|購買", "procurement"), (r"物流", "logistics"), (r"品質", "quality"), (r"試験", "test"),
    (r"生産管理", "production planner"), (r"生産技術|製造技術", "manufacturing engineer"), (r"組立技能者", "assembly technician"), (r"製造", "manufacturing"),
    (r"誘導・航法・制御|推進", "propulsion"), (r"構造", "structural"), (r"熱設計", "thermal"), (r"電気", "electrical"), (r"射場", "launch site"),
    (r"通訳|翻訳", "translator"), (r"開発エンジニア", "development engineer"), (r"エンジニアリーダー", "lead engineer"), (r"エンジニア", "engineer"),
    (r"新卒", "new graduate"), (r"インターンシップ|インターン", "internship"), (r"シニア", "senior"), (r"リーダー", "lead"), (r"マネージャー?", "manager"),
    (r"オープンエントリー|キャリア登録", "open application"), (r"担当", "staff member"),
    # Korean
    (r"오퍼레이터", "operator"), (r"소프트웨어", "software"), (r"엔지니어", "engineer"), (r"기술자", "technician"), (r"영업", "sales"), (r"인턴", "internship"),
    # German: compounds first, then the word for the person
    (r"initiativbewerbung", "unsolicited application"), (r"abteilungsleitung|teamleitung|teamlead\b", "lead"), (r"fachkraft für arbeitssicherheit", "safety officer"),
    (r"zerspanungsmechaniker|cnc-?(?:fräser|dreher)", "machinist"), (r"\w*mechatroniker|\w*mechaniker|chemikant|monteur|elektroniker|elektriker", "technician"),
    (r"labortechniker", "lab technician"), (r"kraftfahrer", "truck driver"), (r"servicetechniker", "field technician"), (r"\w*techniker", "technician"), (r"produktionsmitarbeit\w*|montage(?=\s*\()|montagemitarbeiter", "production technician"),
    (r"qualitätsprüfer", "quality inspector"), (r"qualitätss?\w*", "quality"), (r"einkäufer|einkauf", "buyer"), (r"lagermitarbeiter\w*|lagerist\w*|lager-?\s*/\s*logistikmitarbeiter\w*", "warehouse associate"), (r"lager\w*", "warehouse"), (r"logistik", "logistics"),
    (r"\w*buchhalt\w*", "accountant"), (r"\w*programmierer", "programmer"), (r"laborant\w*", "lab technician"), (r"chemieingenieur", "chemical engineer"), (r"(?:fertigungs|produktions)ingenieur", "production engineer"), (r"elektrokonstrukteur", "electrical design engineer"), (r"objektschutz|werkschutz", "security guard"), (r"empfang\b", "receptionist"), (r"umweltmanagement", "environmental"),
    (r"serviceingenieur", "field service engineer"), (r"prozessingenieur|verfahrensingenieur", "process engineer"), (r"prüfstand\w*", "test stand"),
    (r"cam-?ingenieur", "cnc engineer"), (r"elektroingenieur", "electrical engineer"), (r"ingenieur(?=\b|:)", "engineer"), (r"entwickler", "developer"),
    (r"projektleit\w*|projektmanager", "project manager"), (r"konstruktion|konstrukteur", "mechanical design engineer"), (r"automatisierung\w*", "automation"),
    (r"inbetriebnahme|softwareinbetriebnehmer", "commissioning"), (r"ausbildung zum|ausbildung", "apprentice"), (r"werkstudent\w*", "working student"),
    (r"praktik\w*", "internship"), (r"technischer autor", "technical writer"), (r"kraftstofftechnik", "fuel engineer"), (r"mitarbeiter\w*", "staff member"),
    # French
    (r"candidature spontanée", "spontaneous application"), (r"offre de stage|^stage(?=\s*[-–])|stagiaire|alternance|alternant\b", "internship"),
    (r"technicien\w*(?:[·./]ne|\(ne\))?", "technician"), (r"opérateur\w*(?:[./]rice)?", "operator"), (r"assembleur", "assembler"), (r"soudeu\w+", "welder"),
    (r"ingénieur\w*", "engineer"), (r"ingénierie", "engineering"), (r"logiciel\w*", "software"), (r"développ\w+", "development"), (r"mécatronique|mécanique", "mechanical"),
    (r"électr\w+", "electrical"), (r"essais", "test"), (r"qualité", "quality"), (r"fiabilité", "reliability"), (r"méthodes|industrialisation", "manufacturing engineer"),
    (r"automatisme", "automation"), (r"chef de projet", "project manager"), (r"superviseur des installations", "facilities supervisor"),
    (r"superviseur", "supervisor"), (r"responsable|gestionnaire", "manager"), (r"acheteu\w+", "buyer"), (r"logistique", "logistics"),
    (r"contrôleur qualité", "quality inspector"), (r"contrôleur\b.*\bgestion", "financial controller"), (r"\bpaie\b", "payroll"), (r"finances?|comptab\w+", "finance"),
    (r"affaires réglementaires", "regulatory affairs"), (r"relation client", "customer support"), (r"partenariats", "partnerships"), (r"services généraux", "facilities"),
    (r"scientifique", "scientist"), (r"physicien\w*(?:\.ne)?", "physicist"),
    # Spanish, Portuguese, Italian
    (r"(?:ingeniero|engenheiro)(?:\(a\)|/a)?(?: de)? servi[cç]i?os de campo", "field service engineer"), (r"ingenier[oa]|engenheir[oa]", "engineer"),
    (r"técnic[oa](?:/a)?", "technician"), (r"operari[oa](?:/a)?|mozo|operador\w*", "operator"), (r"almacén", "warehouse"), (r"mantenimiento", "maintenance"),
    (r"producción|produção", "production"), (r"jefe de turno", "shift supervisor"), (r"gerente", "manager"), (r"analista", "analyst"), (r"opera[cç][oõ]es|operaciones", "operations"),
    (r"ventas|vendas|comercial\b", "sales"), (r"servizio clienti", "customer support"), (r"calidad|qualidade", "quality"),
    # Ukrainian, Swedish, Dutch
    (r"охорони праці", "safety"), (r"інженер", "engineer"), (r"оператор", "operator"), (r"верстат\w*", "cnc"), (r"сервісу", "field service"), (r"економіст", "finance"),
    (r"läkare", "physician"), (r"undersköterska", "nurse"), (r"declarant", "customs"),
]]


# ── 2. Postings that are not a job ───────────────────────────────────────────
# Kept out of the default view. "SkillBridge" (a US military work placement) is not on the list:
# those postings name a real job, and only the ones that name none count as an open call.

NOT_A_JOB = phrases("""
    general application* | general applicant* | general job application | general open application | general open call | general opening* | general opportunit* |
    general interest | general submission | general inquir* | general enquir* | general career inquir* | general resume | general internship application | internship general app |
    general expression of interest | expression* of interest | register your interest | open application* | open call | open resume |
    unsolicited | spontaneous application* | speculative | opportunistic | wildcard | initiative application | rolling engineering application |
    resume submi* | job application | job posting template | talent pool | talent community | talent network | early talent pool |
    future opportunit* | future opening* | future open position* | future * opportunit* | future internship opportunit* | future consideration | future * team members | future * roles |
    future teammate | future rock star | interested in an internship | interested in future | internship opportunit* | internship inquir* | looking for internship possibilities |
    don't see | don’t see | can't find | not seeing | something else | other careers | other builders | name your role | build your own role | choose your own adventure |
    insert job | your role here | pitch your own | introduce yourself | what's your passion | what’s your passion | work with us | want to work | join us | join our team | join * in | love aviation |
    dream job | dream internship | do you dream | new adventure | amazing candidate | exceptional candidates | anyone exceptional | outstanding engineer | super engineer | hidden gem |
    rockstar | rock star | head of biscuits | mixologist | pathfinder | hiring event | career day | careers@* | experienced professionals | technical interns and new grads |
    students & interns | early career professionals | engineering opportunities | veterans @ * | co-found with
""")
NOT_A_JOB_MARKS = re.compile(r"^\s*<|/>\s*$", re.I)                     # "<insert job you excel at>"
SKILLBRIDGE = phrases("skillbridge | skill bridge | dow skillbridge | dod skillbridge")


# ── 3. The job table ─────────────────────────────────────────────────────────
# (family, phrases), read from the top. Families are the codes in FAMILIES (enrich_jobs.py).

TRADE_WORDS = """
    technician* | welder* | welding operator* | machinist* | assembler* | fabricator* | electrician* | mechanic | mechanics | millwright* | pipefitter* | pipe fitter* | fitter* |
    painter* | operator | operators | toolmaker* | tool maker* | tool and die | plumber* | rigger* | forklift | material handler* | materials handler* | crane | carpenter* | ironworker* |
    boilermaker* | tube bender* | bender | installer* | lineman | driller* | rig hand* | roustabout* | cdl | truck driver* | delivery driver* | fleet driver* | safety driver* | test driver* | av driver* | grader | foreman | foreperson | journeyman* | apprentice |
    machine shop assistant | shop hand | warehouse associate* | production associate* | manufacturing associate* | production worker* | assembly associate* | assembly specialist* |
    technologist | technologists | cnc programmer* | cmm programmer* | nc programmer* | layup | laminator* | drywall | finisher | compounder* | assistente de production | cell lead | line lead | panel builder* | builder technician*
"""

JOB_TABLE = [(family, phrases(words)) for family, words in [
    # Jobs whose own name would mislead the lines further down
    ("leadership",    "chief * officer | chief * * officer"),
    ("gna",           "recruiter* | recruiting | recruitment | sourcer* | talent acquisition | talent partner* | talent sourc* | talent operations | talent program*"),
    ("gna",           "finance operator* | operations and controls manager* | government rates | travel and expense* | travel & expense* | export compliance | trade compliance | export control*"),
    ("systems",       "chief engineer*"),
    ("software",      "distributed systems"),                       # not systems engineering: it is software that runs on many machines
    ("it",            "security operations center operator* | soc operator*"),   # watches the networks, not a machine
    ("gna",           "security operator*"),                        # a site security officer, not a machine operator
    ("manufacturing", "value stream leader* | value stream lead"),  # runs a production line; the bracket after it names the product
    ("science",       "chief scientist* | electrochemist* | veterinar* | dvm | animal care | animal technician* | husbandry"),
    ("propulsion",    "thrust vector* | tvc | chief pilot* | flight test operator* | flight operator* | drone operator* | uas operator* | uav operator* | mission operator* | "
                      "test pilot*"),
    ("electrical",    "rf front end | analog front end | optical front end | back end equipment | pcb designer* | pcb layout | electrical designer* | layout designer* | layout engineer* | "
                      "layout engineering | ic designer* | circuit designer* | photonics designer* | computer architect* | technology development"),
    ("sales",         "market intelligence | competitive intelligence | price to win | partnering"),
    # Names that are clear in full and would otherwise fall to "manager", "director" or "specialist"
    ("gna",           "intellectual property | ip manager* | ip professional | ip specialist* | patent* | global rewards | reward | federal affairs | congressional affairs | corporate affairs | goverment relations | "
                      "employee relations | hris | exportkontrolle | controlling | early careers lead | leadership development | leadership & culture | career development | internal mobility | transfer pricing | "
                      "sec reporting | investigations specialist* | admin specialist* | change management specialist* | claims specialist* | workforce systems | ap specialist* | gsoc | candidate experience | workforce development partner* | cash analyst* | payment analyst* | "
                      "dispute analyst* | kyc | hedging | investigations analyst* | data protection"),
    ("sales",         "paid media | media relations | media operations | copy lead | event specialist* | event management | trade show | showroom | strategic relationships | market development | tender manager* | "
                      "tender & bid | bid specialist* | deal desk | alliance lead | enterprise accounts | strategic accounts | revops | website specialist* | strategic engagement | opportunity development | "
                      "origination | gtm systems | analyst relations | full stack analyst*"),
    ("product",       "art director* | head of design | architectural visualization | digital product | digital user experience* | product line manager* | product line management | product development manager* | "
                      "ux researcher* | product labeling | video production"),
    ("supply",        "spare parts | global trade manager* | global trade operations | commodity | transportation specialist* | stock control | logistic specialist* | vendor operations | raw materials | commodities | materials purchaser | indirect materials | supervisor materials | plant materials | bom analyst* | material coordinator*"),
    ("it",            "enterprise technology | corporate technology | enterprise applications | comsec | business application specialist* | information security system officer* | gnoc | information security | network & security | insider threat | vulnerab* analyst* | vulnerabilty | backup & dr | network specialist launch team"),
    ("program",       "release manager | agile transformation | cost engineer* | cost engineering | cost value engineer* | cost and value engineer* | estimating engineer* | project estimator*"),
    ("test",          "durability manager* | non destructive evaluation | batch disposition | ram engineer*"),
    ("science",       "biostatistics | cmc stability | head of cmc | director cmc | pharmacovigilance | study start up | tmf operations | study director* | early discovery | analytical development | drug design | msat | quantum algorithms | qpu design"),
    ("ml",            "critic model | risk aware planning | model architecture | embodied | 3d reconstruction | model bring up | vlm | human machine teaming | scenario reconstruction | driver understanding | model factory | data engine lead"),
    ("software",      "dev ops | cryptograph* | infraestructure | engineering manager infra | release engineer devsecops | robotics release engineer* | model release engineer* | build & release engineer* | test & release engineer* | llm serving | driver metrics | accelerator runtime"),
    ("firmware",      "fw sw development | c&dh"),
    ("propulsion",    "cycle performance engineer* | stability and control"),
    ("operations",    "launch & expansion | metro launch | spaceport experience | document control | infrastructure manager* | charging infrastructure"),
    ("data",          "imagery analyst* | space data management"),
    ("electrical",    "infrared | baw filter | eic design | logical design* | package substrate | electro-optic system* | lv devices | physical design | serdes | pcie verification | ucie verification | rugged compute | tempest | power management verification | passive components | mixed signals | si engineer* | displays engineer* | itof | dtof"),
    ("mechanical",    "aerostructures | meche lead | body engineer* | multibody dynamics | structure and dynamics | mechanical research engineer* | fuel systems | fuel handling | actuation systems | actuated systems | balance of plant | pump component design | port engineer* | "
                      "vessel assistant engineer* | tps intern"),
    ("manufacturing", "machine builder* | print optimization | clean line | fatp | value stream manager* | sewing | cam programmer*"),
    ("supply",        "category manager* | dangerous goods | hazmat | inventory control* | production control* | material control*"),
    ("operations",    "spaceport designer* | facilities engineer* | facilities manager* | facility manager* | facilities coordinator* | facilities supervisor* | food service* | sous chef | chef | cook | barista* | "
                      "janitor* | custodian* | porter"),
    ("fde",           "product support | deployment strategist* | deployment lead* | deployment manager* | deployment and training | deployment specialist*"),
    ("manufacturing", "process development | metallization | metallisation"),
    ("ml",            "vision language | ai automation | ai & automation engineer*"),
    ("software",      "red team operator* | formal methods | production engineer database | chief architect* | web developer*"),
    ("product",       "interactive design* | multimedia | technical writer* | technical author* | technical illustrator* | documentation specialist*"),
    ("systems",       "support equipment engineer*"),
    ("mechanical",    "mechanical systems engineer* | mechanical systems integration | mechanical systems designer* | fluids systems | fluid systems engineer* | fluid systems engineering | vehicle fluids | product design engineer* | designer engineer* | mechanical design* | structural design* | thermal analyst* | structural analyst* | stress analyst* | loads analyst* | "
                      "cfd | cad designer* | piping designer* | drafter* | drawing checker* | airframe | stress engineer* | plumbing engineer*"),
    ("fde",           "fleet service* | field trainer* | customer trainer* | field service* | field technician* | field engineer* | field support* | field operations | field ops | field application* | field deployment* | field representative* | field rep | "
                      "forward deployed | fde | fsr | robot support technician* | customer engineer* | installation technician* | servicetechniker"),
    ("it",            "it | information technology | information system security officer* | information systems security officer* | isso | issm | information system security manager* | information systems security manager* | helpdesk | help desk | service desk | desktop support | cad support | plm support | network technician* | data center technician* | "
                      "audio visual | av technician* | av engineer*"),
    ("science",       "lab technician* | laboratory technician* | lab tech | research technician* | vivarium technician* | histology technician*"),
    ("test",          "test technician* | quality technician* | quality control technician* | qc technician* | quality inspector* | qc inspector* | inspector | inspectors | calibration technician* | "
                      "technician quality | reliability technician* | quality assurance technician* | safety technician*"),
    ("test",          "technician training | compliance engineer*"),
    ("trades",        TRADE_WORDS),                                      # filed under manufacturing

    # Office and customer jobs
    ("gna",           "executive assistant* | administrative assistant* | executive business partner* | chief of staff"),
    ("leadership",    "vp | svp | evp | avp | vice president* | chief | ceo | cto | cfo | coo | cio | ciso | cmo | cro | cpo | cso | president | general manager | managing director | country manager* | "
                      "founder | founders | cofounder* | co-founder* | project executive"),
    ("gna",           "administrative | office manager* | office coordinator* | receptionist* | security operations center operator* | power trader* | trader* | accountant* | accounting | payroll | payable | receivable | "
                      "treasury | tax | finance | financial | fp&a | audit | auditor* | sox | controller | controllership | bookkeep* | fixed assets | capital markets | investor relations | "
                      "source to pay | order to cash | fx trading | actuary | transaction* | underwriter* | billing specialist* | billing analyst* | billing manager* | fraud | risk operations | risk management | risk manager* | risk analyst* | collections | credit | insurance | "
                      "counsel | legal | paralegal | attorney* | lawyer* | litigation | contracts | contract manager* | contract administrator* | contract specialist* | contract negotiator* | "
                      "subcontract* | trade compliance | export control* | export compliance | compliance | regulatory affairs | regulatory | policy | government affairs | government relations | "
                      "public affairs | external affairs | privacy | grc | risk officer | enterprise risk | security risk | resilience officer | explosives regulation"),
    ("gna",           "hr | hrbp | human resource* | people | talent | total rewards | compensation | benefits | equity | stock administrat* | employee experience | learning & development | "
                      "learning and development | onboarding specialist* | training specialist* | training manager* | training coordinator* | trainer* | instructional design* | instructor* | "
                      "immigration | workplace | translator* | interpreter* | corporate development | corporate strategy | bizops | business operations | business affairs | "
                      "security officer* | security guard* | guard | physical security | corporate security | close protection | executive protection | front desk | protective services | event security | industrial security | "
                      "facility security | fso | isso | issm | head of security | security manager | security administrator* | security specialist* | deal team | emergency services | "
                      "investigator* | trust & safety | trust and safety | mba | grants"),
    ("test",          "operational safety | safety manager* | safety specialist* | safety coordinator* | safety officer* | ehs | eh&s | hse | environmental health* | environment health*"),
    ("it",            "network administrator* | network engineer* | network engineering | network operations | network architect* | security operations | security analyst* | soc analyst* | system administrator* | systems administrator* | administrator | sysadmin | corporate network | it systems | endpoint | enterprise systems | "
                      "business systems | erp | netsuite | sap | salesforce | servicenow | mulesoft | jamf | okta | iam | identity & access | identity and access | identity management | "
                      "microsoft 365 | plm | enovia | teamcenter | mes | lims | ot engineer | splunk | digital transformation | head of digital"),
    ("program",       "program manager* | programme manager* | project manager* | tpm | epm | program management | project management | pmo | program lead | program director | program analyst* | "
                      "program coordinator* | program planning | program specialist* | program associate* | project lead | project coordinator* | project controls | project director | project engineer* | "
                      "program engineer* | project engineering | scrum | delivery manager* | technical program | technical project | capital project* | engineering programs | process owner"),
    ("supply",        "supply chain | supply | procurement | sourcing | buyer* | purchasing | logistics | logistician* | planner* | production planning | material planning | materials planning | demand planning | "
                      "demand & delivery | inventory | materials manager* | material manager* | material flow | material control | supplier* | warehouse | shipping | receiving | import | "
                      "export | customs | fleet | fulfillment | scheduler* | scheduling | mrp | s&op | kitting | stockroom | expeditor* | order management | returns management | commodity manager* | gsm"),
    ("sales",         "sales | account executive* | account manager* | account director* | account lead* | business development | bd | customer success | sdr representative | bdr | go to market | gtm | "
                      "marketing | marketer | brand* | growth | revenue | presales | pre sales | partnerships | alliances | channel | territory | mid-market | account management | solutions architect* | solution architect* | campaign* | demand generation | partner operations | partner manager* | managing partner | corporate communications | customer support* | customer service* | "
                      "customer experience | customer care | member experience | communications manager* | communications specialist* | communications lead* | communications director* | "
                      "head of communications | communications associate* | communications coordinator* | public relations | pr | content | community | events | event manager* | event coordinator* | "
                      "social media | copywriter* | producer* | video editor* | technical editor* | editor | copy writer* | support agent* | videographer* | filmmaker* | photographer* | cinematographer* | animator* | storyteller* | visual communicator | proposal* | bid manager* | capture | "
                      "estimator* | estimating specialist* | quoting | deal pricing | commercial | outcomes manager* | technical support | technical account | support specialist* | client | strategist | advisor | consultant* | "
                      "devrel | developer relations | developer advocate* | evangelist* | engagement manage* | admissions | liaison | diamond expert"),
    ("gna",           "strategic initiatives | strategy"),
    ("product",       "product manager* | product owner* | product lead | product management | head of product | director of product | product operations | product strategy | product specialist* | "
                      "product analyst* | product champion | product feature owner | product intern | product marketing | product designer* | product design | ux | ui | user experience | industrial design* | "
                      "graphic design* | visual design* | brand design* | motion design* | interaction design* | design manager | design director | designer | designers | concept artist | "
                      "technical artist | human factors | creative"),

    # Engineers named by what they do, whatever the product
    ("fde",           "deployment | deployments | product support | deployed engineer* | mission delivery | commissioning | solutions engineer* | solution engineer* | solutions engineering | solutions development | "
                      "implementation | support engineer* | service engineer* | services engineer* | service engineering | services engineering | applications engineer* | application engineer* | "
                      "applications engineering | application engineering | fae | demo engineer | c-uas training"),
    ("ml",            "machine learning | superintelligence | ml | deep learning | computer vision | perception | reinforcement learning | rl | foundation model* | llm* | nlp | neural network* | inference | mlops | "
                      "ai engineer* | ai researcher* | ai research | ai applied research | ai scientist* | ai infrastructure | ai platform* | ai model* | applied ai | generative ai | agentic | physical ai | spatial ai | edge ai | ai theory | "
                      "ai residency | ai intern | ai tutor* | ai training | ai solutions | ai systems | ai agents | agents | pretraining | pre-training | post-training | alignment | interpretability | "
                      "red team* | safeguards | applied scientist* | robot learning | model engineer* | model training | slam | path planning | behavior planning | motion planning | rfml"),
    ("firmware",      "firmware | embedded | flight software | fsw | fpga | rtos | bare metal | microcontroller* | device driver* | bsp | middleware"),
    ("test",          "software test* | test automation"),
    ("data",          "data engineer* | data platform* | data scientist* | data science | data analyst* | data analytics | data architect* | data annotation | data labeling | data operations | "
                      "data collection | dataops"),
    ("software",      "software | swe | full stack | fullstack | backend | back-end engineer* | back-end developer* | frontend | front-end engineer* | front-end developer* | devops | devsecops | devx | "
                      "developer | developers | developer experience | site reliability | sre | sdet | compiler* | kubernetes | cybersecurity | cyber | security engineer* | security engineering | "
                      "security architect* | application security | product security | penetration tester | adversarial | incident management | triage engineer* | telemetry | oss | bss | sw engineer* | app sw | threat detection | incident response | detection engineer* | detections engineer* | "
                      "kernel engineer* | runtime engineer* | platform engineer* | platform engineering | infrastructure engineer* | cloud | api | web | angular | mobile engineer* | mobile developer* | c++ | android | ios | macos | graphics | "
                      "xr | serious games | linux | search & retrieval | sandboxes | programmer analyst"),
    ("data",          "analytics | business intelligence | business analyst* | operations analyst* | geospatial | gis | geospecific | earth observation | remote sensing | "
                      "knowledge engineer* | ontology | statistic*"),
    ("propulsion",    "flight test* | aerotherm* | propulsion | gnc | adcs | guidance | navigation | gnss | autopilot | state estimation | aerodynamic* | aeroelasticity | rotordynamics | aerothermal | flight dynamic* | "
                      "dynamicist | flight sciences | flight operations | flight ops | flight controls | flight control | flight engineer* | flight computer | airspace | mission operations | mission ops | "
                      "mission design | mission planning | mission manager* | mission director* | mission integration | mission assurance | mission engineer* | mission analyst* | mission analysis | "
                      "mission success | mission applications | mission concepts | mission formulation | mission architecture | mission specialist* | mission lead* | orbital | trajectory | astrodynamics | "
                      "launch operations | launch engineer* | launch director* | launch site | launch conductor* | launch pad | launch systems | launch vehicle | launch mission | turbomachinery | "
                      "turbopump* | combustion | rocket | spacecraft operations | satellite operation* | satellite operator* | satellite controller* | pilot | pilots | astronaut* | range safety | "
                      "range operations | recovery | ordnance | energetics | warhead* | interceptor* | hypersonic* | ballistic* | thruster* | collision avoidance | meteorologist*"),
    ("test",          "test engineer* | test engineering | test operations | test automation | test lead | test manager | test specialist* | test director* | test systems | test equipment | test site | "
                      "test stand | quality engineer* | quality engineering | quality assurance | quality control | quality | qa | qc | reliability | validation | design verification test | verification & validation | "
                      "verification and validation | product assurance | mission assurance | failure analysis | metrology | calibration | certification | homologation | hitl | qms | evaluation engineer* | mrb | nde | ndt | health physic* | "
                      "radiation safety | radiological protection | nuclear safety | system safety | functional safety | safety engineer* | licensing | industrial hygien* | fire protection | "
                      "risk assessment | sustainability compliance"),
    ("manufacturing", "manufacturing engineer* | manufacturing engineering | production engineer* | process engineer* | process engineering | industrial engineer* | industrial engineering | "
                      "industrialization | industrialisation | npi | methods engineer* | repair engineering | mixing | bom engineer* | smt | evaporation | *fabrication | dfma | new product introduction | weld engineer* | welding engineer* | tooling | build engineer | build engineers | build engineering | "
                      "vehicle build | cnc | cam engineer* | additive | 3d print* | equipment engineer* | equipment engineering | equipment development | equipment maintenance | maintenance engineer* | "
                      "factory engineer* | factory development | manufacturing development | continuous improvement | dfm | apqp | layup | composites manufacturing | process integration"),
    ("controls",      "controls engineer* | control engineer* | controls engineering | controls software | control systems | controls systems | controls design | controls lead | controls technician | "
                      "plc | scada | automation | instrumentation | instrument engineer | i&c | i&e | ic&e | hmi | motion control | protection & control | protection and control | controls"),
    ("mechanical",    "fluid power"),
    ("electrical",    "power systems | power system"),
    ("systems",       "systems engineer* | system engineer* | systems engineering | system engineering | systems architect* | system architect* | systems integration | system integration | "
                      "integration engineer* | integration lead* | integration manager* | integration & test | integration and test | mission systems | mbse | v&v | requirements | configuration | "
                      "airworthiness | mdao | multidisciplinary | survivability | design criteria | payload engineer* | low observables | interoperability | human machine teaming | operational analysis | ait"),
    ("electrical",    "electrical | electronic | electronics | ee | ecad | emulation | memory | static timing | sta | ethernet | telecom* | transmission | generator* | motor generator | motor dyno | signal chain | energy distribution | phy | connector* | rf | rfic | mmic | radio | antenna* | pcb | pcba | signal integrity | power electronics | power integrity | sipi | si/pi | analog | "
                      "mixed signal | ams engineer* | asic | rtl | dft | dv engineer* | dv intern | soc | serdes | vlsi | silicon | cpu | gpu | npu | performance model* | ic design | digital ic | digital design | logic design | "
                      "datapath | physical design | place and route | design verification | design verifiction | physical verification | pdk | em/ir | circuit* | semiconductor* | microelectronic* | cmos | "
                      "photonic* | photonics | pic design | optical | optics | optoelectronic* | fiber | fibre | laser* | wafer* | lithograph* | epitax* | thin film | device engineer* | device processing | "
                      "package design | package layout | package engineer* | package sipi | package technology | advanced packaging | packaging engineer* | chip | chips | co-design | codesign | "
                      "battery | batteries | cell engineer* | cell engineering | bms | eps engineer* | electrochemical | harness* | ewis | wireless | microwave | dsp | sdr | modem | spectrum | satcom | elint | "
                      "signal processing | electromagnetic* | emc | emi | electronic warfare | ew | high voltage | power systems | power system | power engineer* | power conversion | power supply | power delivery | "
                      "power distribution | power generation | motor engineer* | motor design | inverter* | substation* | grid | transformer* | switchgear | solar | photovoltaic* | hardware | sensor | sensors | radar | "
                      "lidar | imaging | camera* | interconnect | ran | 5g | 3gpp | network and ip | network connectivity | energy storage | mep | superconducting"),
    ("mechanical",    "mechanical | *fluids | fluidic* | electromechanical | electro mechanical | m&p | corrosion | end effector | naval architect* | mechanism* | structural | structures | thermal | thermodynamic* | heat exchanger* | heat transfer | radiator | fluid | fluids | hydraulic* | hydrodynamic* | pneumatic* | "
                      "cryogenic* | valve* | piping | pipeline | pressure vessel* | hvac | plumbing | cad | fea | stress | loads | vibration | nvh | acoustic* | aeroacoustic* | dynamics engineer* | actuation | "
                      "mechatronic* | materials engineer* | materials engineering | materials scientist* | materials & process* | materials and process* | metallurg* | composite* | softgoods | textile | tribolog* | "
                      "chassis | body in white | powertrain | drivetrain | gearbox | landing gear | vehicle engineer* | vehicle engineering | vehicle design | vehicle dynamics | vehicle interior | "
                      "vehicle integration | gse | mgse | ground support equipment | civil engineer* | civil engineering | geotechnical | architectural engineering | multiphysics | naval engineer* | "
                      "ocean engineer* | marine engineer* | copv | eclss | mass properties | optomechanical | aerospace engineer* | component* engineer* | responsible engineer* | release engineer*"),
    ("science",       "scientist* | *chemist* | *physicist* | *biolog* | *metallurg* | *patholog* | *statistician* | histotech* | postdoc* | research associate* | research fellow | researcher* | laboratory | lab operations | lab manager | "
                      "chemistry | microbiolog* | geolog* | geophysic* | geothermal | reservoir | nuclear engineer* | nuclear engineering | reactor* | neutronic* | shielding | fuel engineer* | "
                      "fuel cycle | fuel development | fuels | molten salt | liquid metals | plasma | fusion | neuroscien* | neuroengineer* | clinical | bioinformatic* | genomic* | protein | assay | "
                      "formulation | process development | bioprocess | immunolog* | oncolog* | pharmacolog* | pharmacist* | toxicolog* | histolog* | pathology | cell culture | tissue culture | medical | "
                      "physician* | doctor | nurse* | psychiatr* | surgeon* | neurosurgeon* | therapist* | clinician* | veterinar* | audiologist* | sonographer* | embryolog* | practitioner | breeder | "
                      "agronom* | drug discovery | computational engineer* | chemical engineer* | electrolysis | membrane | gasification | carbon conversion | epoxy | vacuum | hydrolog* | geoscien* | "
                      "quantum | cryptograph* | physics | exploration | economist* | radiation | dosimetr* | antibod* | combination products | diagnostics development | diagnostic development | "
                      "mathematical model* | modeler | modelling and simulation | olfactory | sensory | fragrance | scent | library science | mining engineer* | drilling engineer* | mineral processing | "
                      "water treatment | wastewater | meteorolog* | characterization"),
    ("ml",            "robotics engineer* | robotics software | robotics | robotic | adas | autonomy | autonomous vehicle engineer* | teleoperat* | manipulation | humanoid | localization | object detection | "
                      "image processing | algorithm* | estimation and tracking"),
    ("software",      "simulation | networking | network development | distributed systems | hpc | database* | observability | performance engineer* | storage engineer* | "
                      "orchestration engineer* | ground software | edge engineer* | edge compute | gateway engineer* | tools engineer* | build & release | formal methods | reverse engineer* | forensics"),
]]

FAMILY_CODES = {family for family, _ in JOB_TABLE}

# Families whose words are ignored in the later parts of an engineer's title (step 4).
FIELD_FAMILIES = {"mechanical", "electrical", "firmware", "controls", "systems", "propulsion", "ml"}
OFFICE_FAMILIES = {"gna", "sales", "product", "program", "supply", "leadership", "it"}

# Tried on the whole title when nothing above fits.
LAST_RESORT = [(family, phrases(words)) for family, words in [
    ("software",      "technical lead manager* | runtime lead"),
    ("operations",    "data center | data centre | datacenter"),
    ("supply",        "materials manage* | material program | materials program | materials coordinator* | materials associate* | carrier relations"),
    ("test",          "test | testing | safety | inspection | verification | yield | qualification | compliance engineer*"),
    ("operations",    "construction | maintenance | real estate | facilities | facility | environmental | sustainability | site"),
    ("manufacturing", "manufactur* | production | assembly | fabrication | weld* | machining | foundry | casting | forging | stamping | paint | coating | shop | factory | build | shift | superintendent* | "
                      "process | mfg | equipment | technician* | driver*"),
    ("propulsion",    "mission* | launch | flight | space* | satellite* | aircraft | strike | engine | engines | orbit*"),
    ("program",       "program | programs | programme | programmes | project | projects | pm"),
    ("fde",           "field | customer | sustainment"),
    ("sales",         "communications | communication | partner | partners | partnership | solutions"),
    ("mechanical",    "design engineer* | product engineer* | product development engineer* | aerospace | vehicle | materials | prototyp* | architecture intern* | cost engineer* | development engineer* neutron"),
    ("electrical",    "power | connectivity | rack | server"),
    ("systems",       "systems | system | integration | architecture"),
    ("data",          "data | analyst* | insights | metrics"),
    ("ml",            "ai"),
    ("science",       "research | nuclear | chemical | lab | labs | r&d | science | sciences | scientific"),
    ("product",       "design intern* | design co-op | design working student"),
    ("operations",    "operations | operational | ops | plant"),
]]

# ... and then these: engineers read the first table, everybody else the second.
ENGINEER_WORDS = [(family, phrases(words)) for family, words in [
    ("ml",            "robot | robots | autonomous"),
    ("software",      "platform | architect | compute | infrastructure | computing | security | runtime | dashboard | payments | programmer*"),
    ("science",       "development engineer* | analysis"),
]]
OTHER_JOB_WORDS = [(family, phrases(words)) for family, words in [
    ("gna",           "security | assistant* | training | business services | business intern"),
    ("software",      "programmer* | platform | infrastructure | architect"),
    ("fde",           "service | services"),
    ("operations",    "supervisor* | specialist* | coordinator* | associate* | manager* | lead | leader | director* | head of | teacher | surveyor* | expert | officer*"),
]]

# Titles that mean one thing at a software company and another everywhere else:
# (phrases, family at a software company, family elsewhere).
DEPENDS_ON_COMPANY = [(phrases(words), soft, hard) for words, soft, hard in [
    ("member of technical staff | member of the technical staff | mts", "ml", "science"),
    ("design engineer*", "software", "mechanical"),
    ("engineering manager* | tech lead manager* | tech lead | manager engineering | manager of engineering | director of engineering | head of engineering | founding engineer* | product engineer* | "
     "director engineering | staff engineer* | senior engineer* | principal engineer*", "software", "other"),
]]
SOFTWARE_SECTORS = {"AI & Software", "Consumer Tech"}
RESEARCHER = phrases("research scientist* | research engineer* | researcher*")        # machine learning if the title or the company says so, else science

# A software job in one of these fields is filed under the field ("Software Engineer, Perception").
SOFTWARE_FIELDS = [(family, phrases(words)) for family, words in [
    ("firmware",   "firmware | embedded | avionics | flight software | fpga"),
    ("ml",         "machine learning | ml | perception | autonomy | computer vision | robot learning | llm* | reinforcement learning | agents | robotics | robot | ai"),
    ("propulsion", "gnc | propulsion | guidance"),
    ("controls",   "controls software | controls engineer*"),
]]

ENGINEER_WORD = phrases("engineer | engineers | engineering | developer | architect | scientist")
AN_ENGINEER = phrases("engineer | engineers")
TECHNICIAN = phrases("technician* | technologist* | mechanic | operator")
TECHNICIANS = phrases("technician | technicians")
NOT_SOFTWARE = re.compile(r"software[- ]defined|\b(?:rf|analog|optical|mixed[- ]signal)\s+(?:front|back)[- ]?end|\bback[- ]?end (?:equipment|process|of line)", re.I)
SOFTWARE_JOB = phrases("software | swe | full stack | fullstack | backend | back-end | frontend | front-end | developer | devops | sre")
AVIONICS = phrases("avionics")
ONLY_RANK = re.compile(r"(?:\W|\b(?:junior|jr|senior|sr|staff|principal|lead|entry|mid|level|levels|open|associate|assoc|founding|\d+|i{1,3}|iv|v|r\d+)\b)*", re.I)
CUT = re.compile(r"\s*[,(){}（）／\[\]|:;@]\s*|\s+[-–—]+\s*|\s*[-–—]+\s+|\s*[–—]\s*|\s+/\s+")

# Words around a job that say nothing about the kind of work.
WRAPPER = re.compile(
    r"\bskill ?bridge\b|\bdo[wd]\b|\bemerging talent\b|\bearly (?:career|talent)\b|\bnew (?:college )?grad(?:uate)?s?\b|\brecent graduate\b"
    r"|\b(?:summer|spring|fall|autumn|winter)\b|\b20[23]\d\b|\ball (?:genders|levels)\b|\bspecial programs\b|\b(?:top )?secret(?: security)? clearance\b"
    r"|\(pipeline\)|-\s*pipeline$|\([a-z](?:\s*/\s*[a-z]){1,3}\)|\b[mfwdhx](?:/[mfwdhx]){1,3}\b|\bmember of (?:the )?technical staff\b(?=.*[,–-]\s*\w)|\bmts\b(?=\s+\w)", re.I)


@lru_cache(maxsize=None)
def plain_title(title):
    """Title in lower case with foreign job words turned into English."""
    t = re.sub(r"\s+", " ", (title or "").replace("\xa0", " ").replace(" ", " ")).strip()
    for rx, english in FOREIGN_WORDS:
        if rx.search(t):
            t = rx.sub(english, t)
    t = re.sub(r"\s+", " ", t).strip()
    return t.lower()


def not_a_job(title):
    """The posting is an open call, a template or a joke, not a job with a name."""
    t = plain_title(title)
    if NOT_A_JOB.search(t.replace("community manager", "manager")) or NOT_A_JOB_MARKS.search(t):   # "Talent Community Manager" is a job
        return True
    rest = re.sub(r"\b(?:internship|intern|fellowship|program|placement)s?\b|[^\w]+", " ", WRAPPER.sub(" ", t)).strip()
    return bool(SKILLBRIDGE.search(t)) and not rest


def _first(table, text, skip=()):
    for family, rx in table:
        if family not in skip and rx.search(text):
            return family
    return ""


@lru_cache(maxsize=None)
def role_family(title, sector=""):
    """Title -> family code. The sector only settles the titles in DEPENDS_ON_COMPANY."""
    t = plain_title(title)
    if not t:
        return "other"
    if not_a_job(title):
        return "general"
    t = re.sub(r"\s+", " ", WRAPPER.sub(" ", t))
    parts = [p.strip() for p in CUT.split(t) if p and not ONLY_RANK.fullmatch(p)]
    if not parts:
        return "other"
    first, engineer = parts[0], bool(ENGINEER_WORD.search(parts[0]))
    if RESEARCHER.search(first):
        ml = sector in SOFTWARE_SECTORS or _first(JOB_TABLE, t, set(FAMILY_CODES) - {"ml"})
        return "ml" if ml else "science"
    family = ""
    for i, part in enumerate(parts):
        skip = OFFICE_FAMILIES if engineer and i else ()
        if AN_ENGINEER.search(part) and not TECHNICIAN.search(part):
            skip = set(skip) | {"trades"}                                # "Crane Engineer" is an engineer
        family = _first(JOB_TABLE, part, skip)
        if not family and not i and not engineer:
            family = _first(LAST_RESORT, part, {"data", "systems", "ml"})                           # "Production Coordinator, Silicon" is production
        if family:
            break
    if family in FIELD_FAMILIES and TECHNICIANS.search(t) and not AN_ENGINEER.search(t):    # "Mechatronics / Electronics Technician"
        family = _first(JOB_TABLE, next(p for p in parts if TECHNICIANS.search(p)))
    if family == "trades":
        return "manufacturing"
    if family in ("software", "firmware") or (family == "test" and SOFTWARE_JOB.search(first)):
        if SOFTWARE_JOB.search(NOT_SOFTWARE.sub(" ", t)):
            return _first(SOFTWARE_FIELDS, t) or family
    if AVIONICS.search(t) and family in ("", "electrical", "systems") or AVIONICS.search(first) and family == "propulsion":
        return "firmware"
    if family:
        return family
    guess = _first(LAST_RESORT, t, OFFICE_FAMILIES if engineer else ())
    for rx, soft, hard in DEPENDS_ON_COMPANY:
        if rx.search(t):
            if sector in SOFTWARE_SECTORS:
                return soft
            guess = guess or hard
            break
    if guess and guess != "other":
        return guess
    return (_first(ENGINEER_WORDS if engineer else OTHER_JOB_WORDS, t)
            or _first(JOB_TABLE, t, {"leadership", "trades"}) or "other")


# ── 4. Plain kind of work ────────────────────────────────────────────────────
# What the reader picks first: hands-on, engineering, software, or business and operations.

KIND_BY_FAMILY = {
    "manufacturing": "hands",
    "mechanical": "engineering", "electrical": "engineering", "propulsion": "engineering",
    "systems": "engineering", "controls": "engineering", "test": "engineering", "science": "engineering",
    "software": "software", "ml": "software", "firmware": "software", "data": "software", "it": "software",
    "supply": "business", "program": "business", "operations": "business", "fde": "business",
    "product": "business", "sales": "business", "gna": "business", "leadership": "business",
}
DESK_FAMILIES = {"sales", "gna", "leadership", "general", "it", "data", "product", "software", "ml", "program"}

ENGINEERING_TITLE = phrases("engineer | engineers | engineering")
MANAGER = phrases("manager | director | head of | vp | svp | evp | avp | vice president | principal")
NOT_ENGINEERING_WORK = phrases("""recruit* | talent | sourc* | procure* | supply chain | buyer | fp&a | financ* | accounting | counsel | legal | program manager* | project manager* | product manager* |
    people | hr | marketing | sales | coordinator | assistant | planner* | scheduler* | business partner""")
SOFTWARE_MAKER = phrases("engineer | engineers | engineering | developer | developers | programmer* | swe | intern | interns | internship* | co-op")
BUSINESS_DEVELOPER = phrases("business developer")
FIRMWARE_CODE = phrases("firmware | embedded | software | fpga | rtos | bsp | device driver*")                       # the rest of the family is avionics hardware
DATA_CODE = phrases("data | scientist* | engineer* | geospatial | gis | business intelligence | bi | statistic*")   # the rest of the family is office analysts
SAFETY_OFFICE = phrases("ehs | eh&s | hse | safety | health | environmental | security")                             # in test, quality and safety
ALSO_HANDS_ON = phrases("build specialist* | inspector | inspectors | shipping associate* | receiving associate* | shipping and receiving | shipping & receiving | warehouse specialist* | warehouse worker* | maintenance supervisor* | maintenance specialist* | machine builder* | construction superintendent* | warehouse clerk* | "
                        "warehouse staff member* | stocker* | nde level | ndt level")
MACHINE_ROOM = phrases("data center technician* | network operations technician*")                                 # IT, but done with tools
CARE_WORK = phrases("nurse* | physician* | doctor | medical assistant* | therapist* | psychiatr* | practitioner* | sonographer* | pharmacist* | audiologist* | clinical operations | clinical trial*")
# In the manufacturing family without a trade word: planning how things are made is engineering, running the line is not.
MAKING_ENGINEERING = phrases("intern | interns | internship* | co-op | working student | industrialization | industrialisation | npi | new product introduction | scientist* | analyst* | expert | member of technical staff | "
                             "process development | development lead | tech lead | technical lead")
TRADE = phrases(TRADE_WORDS)


def names_a_trade(title):
    """The title names hands-on work: a technician, welder, machinist, operator, inspector ..."""
    t = plain_title(title)
    return bool(TRADE.search(t) or ALSO_HANDS_ON.search(t))


def work_type(title, family):
    """'hands' | 'engineering' | 'software' | 'business' | ''. The first line that fits wins:

      a general application, or no title                                     nothing
      a trade word, and no engineer, manager or principal in the job        hands
      software work by title ("Software Engineer, Propulsion")               software
      firmware, data, test, science and manufacturing hold two kinds each    the title decides
      "engineer" in a supply, program, operations, field or office title     engineering,
        unless the job is plainly something else ("Sales Engineer")
      anything else                                                          the family's kind (KIND_BY_FAMILY)
    """
    t = plain_title(title)
    if family == "general" or not t:
        return ""
    base = KIND_BY_FAMILY.get(family, "")
    parts = [p.strip() for p in CUT.split(t) if p and not ONLY_RANK.fullmatch(p)] or [t]
    manager = bool(MANAGER.search(t))
    trade_first = bool(TECHNICIAN.search(parts[0]))
    engineer = bool(AN_ENGINEER.search(t))
    if MACHINE_ROOM.search(t) or family not in DESK_FAMILIES and names_a_trade(t) and not manager and (trade_first or not engineer):
        return "hands"
    if SOFTWARE_JOB.search(NOT_SOFTWARE.sub(" ", t)) and SOFTWARE_MAKER.search(t) and not BUSINESS_DEVELOPER.search(t):
        return "software"
    if family == "firmware":
        return "software" if FIRMWARE_CODE.search(t) else "engineering"
    if family == "data":
        return "software" if DATA_CODE.search(t) else "business"
    if base == "software":
        return base
    engineering = bool(ENGINEERING_TITLE.search(t)) and not NOT_ENGINEERING_WORK.search(t)
    if family == "manufacturing":
        if engineering or "principal" in t or MAKING_ENGINEERING.search(t):
            return "engineering"
        return "business" if manager else "hands"
    if (family == "test" and not engineering and SAFETY_OFFICE.search(t)) or CARE_WORK.search(t):
        return "business"
    return "engineering" if engineering else base


# ── Hard-tech by role ────────────────────────────────────────────────────────
# The board opens on hard-tech jobs. Every job at a hard-tech company counts. At a software company
# in the database a job counts when the job itself is: hands-on, or engineering in one of these fields.
# So Crusoe's mechanical engineers and Applied Intuition's flight test engineers show, and their software, sales and
# forward-deployed jobs stay behind the switch: those are software-company work wherever the customer is.
HARDWARE_FAMILIES = {"mechanical", "electrical", "propulsion", "systems", "controls", "manufacturing", "science", "firmware", "operations", "supply"}
HARDWARE_WORDS = phrases("hardware | manufactur* | mechanical | electrical | vehicle | vehicles | sensor | sensors | motor | motors | robotics | process safety | quality control")


def hard_tech_role(title, family):
    """True when the job is hard-tech work in itself, whatever the company makes."""
    kind = work_type(title, family)
    return kind == "hands" or kind == "engineering" and (family in HARDWARE_FAMILIES or family in ("test", "fde") and bool(HARDWARE_WORDS.search(plain_title(title))))


# ── 5. Level ─────────────────────────────────────────────────────────────────
# (level, phrases), read from the top. A title that says nothing gets its level from the
# years of experience the posting asks for (level_from_years), else "mid".

ASSOCIATE_ENGINEER = phrases("associate engineer")                    # SpaceX's name for a new graduate, start season and all
LEVEL_TABLE = [(level, phrases(words)) for level, words in [
    ("intern",   "intern | interns | internship* | co-op | coop | working student | student | students | emerging talent"),
    ("junior",   "new grad | new grads | new graduate* | new college grad* | college grad* | recent graduate* | recent grad* | university grad* | graduate engineer* | graduate program* | graduate scheme | "
                 "graduate role | graduate | entry level | early career* | early talent | apprentice* | apprenticeship* | trainee* | junior | jr"),
    ("director", "director | head of | head | vp | svp | evp | avp | vice president* | chief | president | ceo | cto | cfo | coo | cio | ciso | cmo | cro | cpo | cso | general manager | managing director"),
    ("staff",    "staff | principal | lead | team leader | group leader | research leader | project leader | line leader | site leader | system leader | ops leader | fellow | distinguished | architect | expert | supervisor* | superintendent* | foreman | foreperson | senior manager* | sr manager* | sr. manager* | "
                 "level 4 | level 5 | level 6 | level 7 | l4 | l5 | l6 | l7"),
    ("senior",   "senior | sr | level 3 | l3 | experienced"),
    ("junior",   "associate engineer | associate engineers | associate scientist* | associate analyst* | associate software | associate mechanical | associate electrical | associate technician* | level 1 | l1"),
    ("mid",      "all levels | open level | multiple levels | level 2 | l2"),
]]
SEASON = re.compile(r"\b(?:spring|summer|fall|autumn|winter)\s*(?:20)?2\d\b|\b20[23]\d (?:spring|summer|fall|autumn|winter)\b", re.I)   # "Summer 2027": an internship

# Words that look like a level and are not one: "Recruiter, Early Career" hires graduates, "Intern Program Manager" runs the programme.
HIRES_GRADUATES = phrases("recruiter* | recruiting | recruitment | talent acquisition | campus | university relations | early career* lead | early career* program manager*")
SENIOR = phrases("senior | sr")
RUNS_INTERNSHIPS = phrases("intern experience | intern program | internship program manager* | intern recruit* | internship coordinator* | intern coordinator*")
STARTER = phrases("junior | jr | apprentice* | trainee*")
NOT_DIRECTOR = phrases("assistant to | assistant | to the | to ceo | coordinator | office of | crew chief | photonic* | chief of staff | chief engineer* | chief pilot* | chief scientist* | chief architect* | "
                       "flight director* | mission director* | launch director* | test director*")
LIKE_STAFF = phrases("chief engineer* | chief pilot* | chief scientist* | chief architect* | flight director* | mission director* | launch director* | test director*")
NOT_STAFF = re.compile(r"\b(?:member|members) of (?:the )?(?:\w+ )?(?:projects )?staff\b|\bchief of staff\b|\bstaff member\b|\b(?:support|operations|business|temporary) staff\b|"
                       r"\bstaff (?:accountant|nurse|physician|audiologist)\b|\blead (?:gen|generation|time|times|acid)\b", re.I)
HEAD_OF_WHAT = re.compile(r"\b(?:over|bobble|end|print|robot)[- ]?head\b", re.I)

# "Engineer II", "Technician III - B Shift". A range takes its lowest step ("II/III" is II).
NUMERAL = re.compile(r"(?<!phase )(?<!class )(?<!type )(?<!stage )(?<!block )(?<!mark )(?<!site )(?<!unit )(?<!part )(?<!title )(?<!tier )(?:(?<=[a-z)] )|(?<=\()|(?<=levels ))"
                     r"(?:(i{2,3}|iv|vi?)(?=$|[\s,()/:;–—-])|(i)(?=$|\s*[,()|:;–—-]|\s*/\s*i))(?!\s*&|-v\b)", re.I)
NUMERAL_STEP = {"i": 1, "ii": 2, "iii": 3}

BOSS = phrases("manager* | director | head | lead | supervisor*")


def title_level(title, hands_on=False):
    """The level the title itself states, or '' when it states none. For hands-on work a high
    grade ("Welder IV", "Level 4") is a senior tradesperson, not staff or principal."""
    whole = plain_title(title)
    t = NOT_STAFF.sub(" ", HEAD_OF_WHAT.sub(" ", whole))
    for level, rx in LEVEL_TABLE:
        m = rx.search(t)
        if m and (level == "intern" and RUNS_INTERNSHIPS.search(t) or level == "junior" and HIRES_GRADUATES.search(t) and not STARTER.search(t)):
            continue
        if level == "director":
            if SEASON.search(t):
                return "junior" if ASSOCIATE_ENGINEER.search(t) else "intern"
            if LIKE_STAFF.search(whole):
                return "staff"
            if NOT_DIRECTOR.search(whole):
                continue
        if level == "senior" and not m:
            n = NUMERAL.search(t)
            if n:
                step = NUMERAL_STEP.get((n.group(1) or n.group(2)).lower(), 4)
                return {1: "junior", 2: "mid", 3: "senior"}.get(step, "senior" if hands_on else "staff")
        if level == "staff" and m and SENIOR.search(t) and all(w == "architect" for w in rx.findall(t)):
            return "senior"                                              # "Senior Architect" says senior
        if m:
            return "senior" if level == "staff" and hands_on and re.match(r"l", m.group(0)) and re.search(r"\d", m.group(0)) else level
    return ""


def job_level(title):
    """The level by title alone; 'mid' when it states none."""
    return title_level(title, names_a_trade(title)) or "mid"


def level_from_years(years, title, hands_on=False):
    """Years of experience the posting asks for -> level, or '' to keep the default.

      years asked for    most jobs    managers    hands-on work
      1                  junior       (mid)       junior
      2 to 4             mid          mid         mid
      5 to 7             senior       senior      mid
      8 or more          staff        senior      mid

    Two years is not a new graduate. A technician is senior when the title says so: shops ask
    for long experience at every grade.
    """
    if not years:
        return ""
    boss = bool(BOSS.search(plain_title(title)))
    if years <= 1:
        return "mid" if boss else "junior"
    if years <= 4 or hands_on:
        return "mid"
    return "senior" if years <= 7 or boss else "staff"


# ── 6. Security clearance and US citizenship, in the posting's own words ─────
# Three different things, never mixed:
#   now      the posting requires a security clearance and does not offer to let the reader get one
#            ("Active TS/SCI clearance", "Secret clearance required")
#   able     the reader must be able to get one ("eligible to obtain", "or the ability to be cleared")
#   citizen  the posting asks for a US citizen or a "US person" (citizen, green card, refugee, asylee)
# Each comes with the sentence that says so. A sentence never counts when it
#   - is legal small print, or sits under a "preferred" heading, or calls a clearance an asset;
#   - says no clearance is needed (NEGATED);
#   - is about some other job ("may be required for certain projects", "if the position is so
#     designated", "For U.K. roles:" on a job in California) (OTHER_JOBS, role_scope_fits);
#   - speaks of clearances without asking the reader for one: a duty ("process personnel
#     clearances"), a mechanical clearance, the company's own facility clearance.
# Every rule here was written against a sentence the board got wrong; the tests name them.

QUOTE_MAX = 240
WORDING = ("now", "able", "citizen")

BLOCK_TAG = re.compile(r"<(?:br|/?(?:p|li|div|ul|ol|tr|table|section))\b[^>]*>", re.I)
HEADING_TAG = re.compile(r"<h[1-6]\b[^>]*>(.*?)</h[1-6]>", re.I | re.S)
BOLD_LINE = re.compile(r"<(p|div)\b[^>]*>\s*(?:<(?:span|u|em)\b[^>]*>\s*)*<(?:strong|b)\b[^>]*>((?:(?!</(?:strong|b)>).)*)</(?:strong|b)>\s*(?:</(?:span|u|em)>\s*|<br\s*/?>\s*|&nbsp;)*</\1>", re.I | re.S)
NEW_SENTENCE = re.compile(r"(?<!\be\.g\.)(?<!\bi\.e\.)(?<!\bincl\.)(?<!\betc\.)(?<=[a-z0-9)\]][.!?])\s+(?=[A-Z])|(?<=[a-z)\]]);\s+")
MANGLED = (("Â§", "§"), ("Â ", " "), ("â€™", "'"), ("â€œ", "“"), ("â€\x9d", "”"), ("â€“", "–"), ("â€”", "—"), ("Â·", "·"))     # text saved in one encoding and read in another
WISH_HEADING = phrases("preferred | nice to have* | nice-to-have* | bonus | bonus points | desired | desirable | plus | pluses | ideal | ideally | extra credit | good to have | even better | stand out | what sets you apart | "
                       "helpful | not required | optional")
WISH = phrases("preferred | preferably | preference | nice to have | a plus | plus | bonus | desired | desirable | advantage* | beneficial | ideally | helpful | not required | not necessary | not needed | no clearance | if applicable | "
               "an asset | a significant asset | a strong asset | a real asset | a definite asset | considered an asset | welcome | welcomed | valued | not mandatory | not essential | highly regarded")
NEGATED = re.compile(r"\bno (?:\w+ ){0,3}?clearance|\bclearance (?:is |are )?not\b|\b(?:do(?:es)? not|doesn't|don't|will not|won't)(?: \w+)? (?:require|need)\b|\bnot (?:a )?requirement\b", re.I)
OTHER_JOBS = re.compile(r"\bmay (?:also )?be (?:contingent|subject|limited)\b|\bmay be required to\b|\bmay (?:also )?(?:apply|hinge|depend|include)\b|"
                        r"\bfor (?:some|certain) (?:\w+ )?(?:projects?|roles?|positions?|programs?|assignments?|engagements?|accounts?)\b|"
                        r"\b(?:some|certain|many) (?:\w+ )?(?:roles?|positions?|projects?|assignments?|activities)\b[^.;]{0,20}?\b(?:may |might |will )?(?:also )?(?:require|need)|\bonly some roles\b|"
                        r"\bdepending on (?:the |your )?(?:role|position|project|program|assignment)|\bdepends on\b|\bany applicable\b|"
                        r"\bif (?:the |this )?(?:position|role) is (?:so )?designated\b|\bshould (?:the |this )?(?:position|role) require\b|\bwill be listed\b|\bsay so in\b|"
                        r"\b(?:roles|positions|jobs) that (?:require|carry)\b|\bgenerally treated\b|\bfailure to (?:obtain|maintain)\b", re.I)
IF_NEEDED = re.compile(r"\b(?:if|where|when) (?:required|needed|applicable|necessary)\b", re.I)      # "able to obtain one if required" still asks for the ability
CITIZEN_IF_NEEDED = re.compile(r"(?:citizen\w*|persons?|status|residen\w+|requirement)\b[^.;]{0,30}?\b(?:if|where|when) (?:required|needed|applicable|necessary)\b", re.I)
CITIZEN_MAYBE = re.compile(r"(?:citizen\w*|persons?|status|residen\w+)\b[^.;()]{0,40}?\bmay (?:also )?be (?:required|necessary|needed)|\bmay (?:also )?require\b[^.;]{0,40}?(?:citizen|person|status)", re.I)
SMALL_PRINT = re.compile(r"polygraph protection|without regard|regardless of|discriminat|equal opportunity|equal employment|protected (?:veteran|class|characteristic|status|by)|marital status|sexual orientation|"
                         r"affirmative action|accommodation|e-verify|without limitation", re.I)

CLEARANCE = re.compile(r"\bclearances?\b|\bts\s?[/-]\s?sci\b|\btop[\s-]secret\b|\bsecurity[- ]cleared\b", re.I)
OTHER_CLEARANCE = re.compile(r"\b(?:customs?|medical|mechanical|electrical|tight|tool|thread|fda|510\(k\)|regulatory|airspace|flight|height|ground|vertical|import|export|legal|drug|badge|guest|marketing|credit|"
                             r"trademark|ip|music|rights|check|payment|background|faa|atc|visa|travel|site|safety|physical|health|police|criminal|launch|range|frequency|spectrum|release|line|creepage|atf|explosives?|premarket|market)\s+clearances?|"
                             r"\bclearances?\s+(?:fits?|holes?|analys\w+|networks?|distances?|issues|between|gaps?|check\w*|guardrails?|reviews?|workflows?)\b|\bclearances and\b|"
                             r"\bcreepage\s*(?:/|and|&)\s*clearances?|\bclearances?\s*(?:/|and|&)\s*creepage|\bfacility (?:security )?clearances?(?: \(fcl\))?|\bfcl\b|"
                             r"\bclearances?,\s*(?:tolerances?|fits?|alignment)|\b(?:tolerances?|envelopes?|dimensions?),\s*clearances?", re.I)
NOT_ABOUT_THE_READER = re.compile(r"\b(?:knowledge of|familiar\w*|understanding of|experience|recruit\w*|candidates requiring|clearance process\w*|process\w* (?:of )?clearances?|manage\w* (?:\w+ )?clearances?|"
                                  r"those with an active|with an active|if you (?:have|hold)|may (?:provide|be eligible|require|need)|might|differential|premium|compensation|additional pay|programs? that|"
                                  r"customers?|for (?:employees|personnel|staff)|coordinat\w+|administ\w+|track\w*|previously|formerly held|responsible for|clearance (?:eligibility )?may be|"
                                  r"adherence to|compliance with|classification levels?|impact level|clearance (?:application|records?|management|packages?|paperwork|team|holders?)|"
                                  r"who leads|cleared workforce|roadmap to|win (?:prime )?contracts)\b|"
                                  r"^(?:[\w &/-]{3,40}:\s+)?(?:navigate|agree|secure|build|lead|design|provide|ensure|collaborate|work with|coach|support|help|partner|own|drive|develop|resolve|conduct|perform|process|manage|run|guide|define|"
                                  r"oversee|serve|execute|implement|establish|review|prepare|monitor|handle|facilitate|direct|supervise|advise|draft|negotiate|assist|personnel and)\b", re.I)
TO_GET = re.compile(r"\b(?:able|ability|eligib\w+|capab\w+|qualif\w+|willing\w*)\b[^.;]{0,80}?\b(?:obtain\w*|get|gain|receiv\w+|acquir\w+|achiev\w+|attain|secure|granted|hold|maintain|undergo|pass|clearances?|cleared)\b|"
                    r"\bobtain\w*\b[^.;]{0,60}(?:clearance|ts\s?/\s?sci|secret)|\bclearance[- ]eligib\w+|\bclearable\b|\bundergo\b|\bsubject to\b|\bclearance (?:must|can|will|to) be (?:obtained|granted)|\bapply for\b|\bclearance and eligibility\b|"
                    r"\bfuture\b[^.;]{0,40}clearance|\bclearance[^.;]{0,30}\bwill be required\b|\b(?:ready|prepared) to (?:complete|undergo|go through)\b", re.I)
A_CLEARANCE = r"(?:\bclearances?\b|\bts\s?[/-]{1,2}\s?sci\b|\btop[\s-]secret\b|\bcleared\b)"
HOLDS_ONE = re.compile(r"\b(?:active|current|currently|existing|already|in-scope|valid)\b[^.;]{0,60}?(?:clearance|ts\s?[/-]{1,2}\s?sci|top[\s-]secret|\bsecret\b|cleared)", re.I)
ASKS_FOR_ONE = re.compile(r"\b(?:hold|holds|holding|possess\w*|have|has|having|maintain\w*|requires?|required|must|need\w*|mandatory|minimum)\b[^.;]{0,50}?" + A_CLEARANCE + "|"
                          r"\bwith (?:an? |at least (?:an? )?|minimum |appropriate |the (?:appropriate|required|necessary) )(?:[\w.]+[\s/-]+){0,5}?(?:clearances?\b|ts\s?[/-]{1,2}\s?sci\b)|"
                          r"(?:\bclearances?|\bts\s?[/-]{1,2}\s?sci|\btop[\s-]secret|\bsci|\bpoly\w*)\b[^.;]{0,40}?\b(?:required|mandatory|needed|necessary|a must)\b|"
                          r"\b(?:security[- ])?cleared\b", re.I)
REQUIREMENTS = re.compile(r"\bclearance requirements?\b", re.I)          # "due to security clearance requirements": there is one to pass, nothing says the reader holds it
SECURITY_KIND = re.compile(r"\b(?:security|government|dod|doe|secret|sci|ts|q|l|nato|supo|cleared|polygraph|public trust)\b|\bclearance (?:is )?(?:required|mandatory|needed)|\beligib", re.I)
# a plainer word counts only when it describes the clearance itself: "an active clearance", "obtain and maintain a clearance".
# ("for each US device, covering claims and the evidence needed for clearance" is a medical regulator's clearance.)
KIND_BEFORE = re.compile(r"\b(?:active|current|existing|valid|national|federal|us|uk|australian|canadian|german|level|obtain\w*)\s+(?:[\w/&-]+\s+){0,3}?clearances?\b", re.I)
OR_ABLE = re.compile(r"\bor\b,?\s+(?:\w+ ){0,3}?(?:abilit|able|eligib|willing|obtain|capab|can |clearable)", re.I)
A_STEP_UP = re.compile(r"upgrad|up[- ]?level|higher|additional|(?<![/-])\bsci\b|\bsap\b|poly", re.I)      # "active Secret, or willingness to upgrade": the reader still holds one today
KEEPS_IT = re.compile(r"\b(?:active|current|currently|existing|already)\b[^.;]{0,90}?(?:clearance|ts\s?/\s?sci|secret|possess\w*|holds?)", re.I)
GETTING = re.compile(r"\b(?:abilit\w+|able|eligib\w+|capab\w+|willing\w*) to\b|\bobtain", re.I)
CLEARANCE_LINE = re.compile(r"^(?:u\.?s\.? |us |dod |doe |active |current )*(?:(?:top )?secret|ts\s?[/-]{1,2}\s?sci|q|l)\b.{0,40}$|"
                            r"^(?=.{0,40}\b(?:secret|ts|sci|dod|doe|government|us|uk|nato|australian|canadian|national|federal|baseline|nv[12])\b).{0,30}clearance\W*$", re.I)     # a bare bullet: "TS/SCI clearance", never just "Security clearance"

US = r"(?:\bu\.?\s?s\.?a?\.?|\bunited states|\bamerican)\s*"
US_CITIZEN = re.compile(US + r"(?:citizen\w*|persons?\b|nationals\b|national\b(?=\s*(?:[,.;)]|or\b|and\b|$)))|citizen\w*\s+(?:of|or national of|or permanent resident of) (?:the )?(?:u\.?s|united states)|"
                        r"\bpermanent residen\w+[^.;]{0,40}(?:u\.?s\b|united states|green card)|\bgreen card\b|\bs\. (?:citizen\w*|persons?\b)", re.I)
ASKS = re.compile(r"\bmust\b|\brequire\w*|\bonly\b|\bneed\w*|\beligib\w+|\blimited to\b|\brestricted to\b|\bapplicants?\b|\bcandidates?\b|\bto conform\b|\bto comply\b|\bcitizenship\b|\bopen to\b|\bstatus\b|\bhave to\b|\bshould be\b|"
                  r"\bdue to\b|\bproof of\b", re.I)
NOT_ASKED = re.compile(r"\b(?:not required|not a requirement|no (?:citizenship|requirement)|knowledge of|understanding of|familiar\w*|experience (?:with|in|working|hiring|recruiting)|train\w* |screen\w*|preferred|a plus|salary|pay range|"
                       r"ote range|sponsorship (?:is )?available|(?:will|can|do|does) sponsor|we sponsor|must evaluate|foreign nationals|non-us persons?|any non|reserves the right|citizenship (?:documentation|records?|paperwork) for|in the absence of|may choose not to|disclosure of)\b|^experience\b", re.I)
REQUIRES_IT = re.compile(r"\bmust\b|\brequired\b|\brequires?\s+(?:\w+\s+){0,3}?[\"“‘']?(?:us\s+)?(?:citizen\w*|persons?)\b", re.I)      # "may require authorization" is not it
CITIZEN_ONLY = re.compile(r"citizenship\b[^.;]{0,30}\b(?:is )?(?:required|requirement|mandatory)|(?:must|requires?|only)\b[^.;]{0,30}" + US + r"citizen", re.I)
OR_OTHER_STATUS = re.compile(r"\bpersons?\b|permanent resident|green card|refugee|asylee|authoriz", re.I)
OR_ELIGIBLE = re.compile(r",?\s*(?:or|and/or) (?:be |otherwise |must be )?(?:eligible|able|capable)\b.*$", re.I | re.S)


def posting_lines(text):
    """Posting HTML or plain text -> [(under a "preferred" heading, sentence)]."""
    t = html.unescape(text or "")
    if re.search(r"<(?:p|li|br|div)\b", t, re.I):
        t = re.sub(r"\s+", " ", t)                                       # in HTML a line break is only a space
    t = HEADING_TAG.sub(lambda m: "\n\x01" + m.group(1) + "\n", t)
    t = BOLD_LINE.sub(lambda m: "\n\x01" + m.group(2) + "\n", t)
    t = re.sub(r"<[^>]+>", "", BLOCK_TAG.sub("\n", t))
    t = html.unescape(t).replace("\xa0", " ").replace("\u202f", " ").replace("’", "'")
    for bad, good in MANGLED:
        t = t.replace(bad, good)
    out, wish = [], False
    for raw in t.split("\n"):
        line = re.sub(r"\s+", " ", raw.replace("\x01", "")).strip(" •·*-–—\t")
        if not line:
            continue
        if len(line) <= 90 and ("\x01" in raw or line.endswith(":") or line.isupper() and len(line) > 12):
            wish = bool(WISH_HEADING.search(line))
            if not ("\x01" in raw and (CLEARANCE.search(line) or US_CITIZEN.search(line))):
                continue
            if len(line.split()) <= 6:                                  # "Security clearance:" names a section and asks for nothing
                continue
        out.extend((wish, s.strip()) for s in NEW_SENTENCE.split(line) if s.strip())
    return out


def quote(sentence, start=0):
    """The sentence as the posting has it, at most QUOTE_MAX characters. A cut is marked with an
    ellipsis, and a closing "or eligible to obtain ..." is always kept: without it the quote would
    sound stricter than the posting."""
    s = sentence.strip()
    if len(s) <= QUOTE_MAX:
        return s
    if start > QUOTE_MAX // 2:
        cut = max(s.rfind(mark, 0, start) for mark in (", ", ": ", " - ", " – ", "(")) + 1
        s = "… " + s[cut if cut > start - QUOTE_MAX // 2 else s.rfind(" ", 0, start - 60) + 1:].strip()
        if len(s) <= QUOTE_MAX:
            return s
    tail = OR_ELIGIBLE.search(s)
    end = ""
    if tail and tail.end() > QUOTE_MAX - 2:
        end = tail.group(0).strip(" ,")
        end = " … " + (end if len(end) <= 110 else end[:106].rsplit(" ", 1)[0] + " …")
    room = QUOTE_MAX - (len(end) or 2)
    return s[:min(room, tail.start() if end else room)].rsplit(" ", 1)[0].rstrip(" ,;:") + (end or " …")


def _plain_us(s):
    """"U.S." without its full stops, so that a rule can tell where a clause ends."""
    return re.sub(r"\bU\.\s?S\.(?:\s?A\.)?", "US", s)


def _names_a_security_clearance(s):
    """True when a word that makes it a security clearance sits close to the word "clearance":
    "at architecture level" eighty letters away says nothing about "clearances, tolerances"."""
    return bool(KIND_BEFORE.search(s)) or any(SECURITY_KIND.search(s[max(0, m.start() - 60): m.end() + 60]) for m in CLEARANCE.finditer(s))


def _or_able(s):
    """"... or eligibility for one", "or the ability to be cleared": the reader need not hold one today."""
    m = OR_ABLE.search(s)
    if not m:
        return False
    rest = s[m.start(): m.start() + 70]
    return bool(re.search(r"obtain|\bget\b|be cleared", rest, re.I)) or not A_STEP_UP.search(rest)


def _clearance_kind(s):
    """'now' | 'able' | '' for one sentence."""
    s = _plain_us(s)
    if US_CITIZEN.search(s):
        s = re.sub(r"^(?:security )?clearance:", " ", s, flags=re.I)
    s = OTHER_CLEARANCE.sub(" ", s)
    if not CLEARANCE.search(s) or not _names_a_security_clearance(s):
        return ""
    if SMALL_PRINT.search(s) or WISH.search(s) or NEGATED.search(s) or OTHER_JOBS.search(s) or NOT_ABOUT_THE_READER.search(s):
        return ""
    kind = _hold_or_get(s)
    return "" if kind == "now" and IF_NEEDED.search(s) else kind        # "a clearance, if required" asks for nothing today


def _hold_or_get(s):
    get = TO_GET.search(s)
    if get:
        # "Active Secret, with the ability to obtain TS/SCI" holds one today; "currently a citizen able to obtain one" does not
        has = next((m for m in KEEPS_IT.finditer(s) if not GETTING.search(m.group(0))), None)
        return "now" if has and has.start() < get.start() and not _or_able(s) else "able"
    if _or_able(s):
        return "able"
    if HOLDS_ONE.search(s):
        return "now"
    if REQUIREMENTS.search(s):
        return "able"
    return "now" if ASKS_FOR_ONE.search(s) or CLEARANCE_LINE.search(s) else ""


def _citizen_rank(s, asks=False):
    """0 = says nothing about the reader; higher = a plainer, stricter statement.
    asks: the same sentence already asks the reader for a clearance, so its "US citizen" is part of the ask."""
    plain = _plain_us(s)                                 # "U.S." has full stops that would end a clause too early
    if not US_CITIZEN.search(s) or SMALL_PRINT.search(s) or NOT_ASKED.search(plain) or OTHER_JOBS.search(plain) or CITIZEN_IF_NEEDED.search(plain) or CITIZEN_MAYBE.search(plain):
        return 0
    if (CITIZEN_ONLY.search(s) or (len(s) <= 40 and re.search(r"citizen", s, re.I))) and not OR_OTHER_STATUS.search(s):
        return 3                                         # citizens only, or a bare line: "U.S. citizen."
    if REQUIRES_IT.search(plain):
        return 2
    return 1 if asks or ASKS.search(s) or len(s) <= 70 else 0


def read_wording(text):
    """Posting text -> {"now": quote, "able": quote, "citizen": quote}, holding only what the posting asks for."""
    found, best, before, scoped = {}, 0, "", set()
    for wish, s in posting_lines(text):
        if re.match(r"(?:and|or)\b", s) and before:        # a bullet broken in two: "…eligible to obtain" / "and maintain a clearance"
            s = before + " " + s
        before = s
        kind = "" if wish and not re.search(r"\bmust\b|\brequired\b", s, re.I) else _clearance_kind(s)
        # the first sentence wins, but one that opens "For U.K. roles:" gives way to one for every reader
        if kind and (kind not in found or (kind in scoped and not ROLE_SCOPE.match(s))):
            found[kind] = quote(s, CLEARANCE.search(s).start())
            scoped.discard(kind) if not ROLE_SCOPE.match(s) else scoped.add(kind)
        rank = _citizen_rank(s, asks=bool(kind))
        if rank > best and not (wish and rank < 2):
            best, found["citizen"] = rank, quote(s, US_CITIZEN.search(s).start())
    return {k: found[k] for k in WORDING if k in found}


TITLE_CLEARANCE = re.compile(r"\b(?:secret|security|active|current|dod|doe|q|required)\b[^,;]{0,20}\bclearance\b|\bclearance\W+(?:required|eligib\w+|needed|mandatory)|\bts\s?/\s?sci\b|\btop secret\b|\bcleared\b|\bclearable\b", re.I)


def title_wording(title):
    """'now' | 'able' | '' from the title: "(Clearance Required)" or "Clearance Eligible"."""
    if not TITLE_CLEARANCE.search(OTHER_CLEARANCE.sub(" ", title or "")) or re.search(r"\b(?:desired|preferred|a plus|optional)\b", title, re.I):
        return ""
    return "able" if re.search(r"\b(?:eligib\w*|obtain\w*|clearable|ability)\b", title, re.I) else "now"     # whole words: "Reliability" is not "ability"


ROLE_SCOPE = re.compile(r"^(?:for |if (?:this|the) (?:role|position) is (?:based|located) in (?:the )?)(u\.?\s?s\.?a?\.?|united states|u\.?\s?k\.?|united kingdom|canad\w+|australia\w*|german\w*)"
                        r"(?:[- ]?(?:based )?(?:roles?|positions?|candidates?|applicants?|employees?|locations?)\b|,)", re.I)
SCOPE_PLACES = (
    (re.compile(r"^(?:u\.?\s?k|united k)", re.I), re.compile(r"united kingdom|\buk\b|england|scotland|wales|london|bristol|oxford|cambridge|manchester|glasgow|edinburgh|harwell|reading|belfast", re.I)),
    (re.compile(r"^canad", re.I), re.compile(r"canada|toronto|vancouver|montr[eé]al|ottawa|calgary|waterloo|, (?:on|bc|qc|ab)\b", re.I)),
    (re.compile(r"^australia", re.I), re.compile(r"australia|sydney|melbourne|brisbane|perth|adelaide|canberra", re.I)),
    (re.compile(r"^german", re.I), re.compile(r"germany|deutschland|munich|münchen|berlin|hamburg|stuttgart|bremen|ottobrunn", re.I)),
)


def role_scope_fits(sentence, location, in_us):
    """False when a sentence opens "For U.K. roles:" and the job is somewhere else. A job with no
    place given keeps the sentence: the reader can see who it is for."""
    m = ROLE_SCOPE.match(sentence or "")
    if not m or not (location or "").strip():
        return True
    for country, places in SCOPE_PLACES:
        if country.match(m.group(1)):
            return bool(places.search(location))
    return bool(in_us)
