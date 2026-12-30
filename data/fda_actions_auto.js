// openFDA, read 2026-12-29. Written by scripts/fetch_fda_approvals.py
const FDA_ACTIONS = [
 {
  "company": "HistoSonics",
  "action": "Device cleared (510(k))",
  "product": "Edison System",
  "date": "2026-11-23",
  "number": "K261233",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K261233"
 },
 {
  "company": "CMR Surgical",
  "action": "Device cleared (510(k))",
  "product": "Versius Surgical System (Versius Plus)",
  "date": "2026-10-21",
  "number": "K261252",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K261252"
 },
 {
  "company": "Biolinq",
  "action": "Device cleared (510(k))",
  "product": "Biolinq Shine Autonomous Time-in-Range Microsensor",
  "date": "2026-09-18",
  "number": "K262599",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K262599"
 },
 {
  "company": "SonoMotion",
  "action": "Device cleared (510(k))",
  "product": "Stone Clear (BWSC-LP9-02)",
  "date": "2026-07-29",
  "number": "K262200",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K262200"
 },
 {
  "company": "Freenome",
  "action": "Device approved (PMA)",
  "product": "SimpleScreen™ CRC",
  "date": "2026-07-24",
  "number": "P250029",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpma/pma.cfm?id=P250029"
 },
 {
  "company": "Zeta Surgical",
  "action": "Device cleared (510(k))",
  "product": "Zeta TMS Navigation System",
  "date": "2026-07-09",
  "number": "K261471",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K261471"
 },
 {
  "company": "HistoSonics",
  "action": "Device cleared (510(k))",
  "product": "HistoSonics® Planning Tool",
  "date": "2026-05-29",
  "number": "K252947",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K252947"
 },
 {
  "company": "Visby Medical",
  "action": "Device cleared (510(k))",
  "product": "Visby Medical Flu and COVID-19 Test",
  "date": "2026-05-27",
  "number": "K253971",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K253971"
 },
 {
  "company": "Zeta Surgical",
  "action": "Device cleared (510(k))",
  "product": "Zeta Navigation System",
  "date": "2026-05-01",
  "number": "K253663",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K253663"
 },
 {
  "company": "SonoMotion",
  "action": "Device cleared (510(k))",
  "product": "Break Wave",
  "date": "2026-04-29",
  "number": "K261086",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K261086"
 },
 {
  "company": "Cala Health",
  "action": "Device cleared (510(k))",
  "product": "Cala kIQ Plus",
  "date": "2026-03-17",
  "number": "K253587",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K253587"
 },
 {
  "company": "SonoMotion",
  "action": "Device cleared (510(k))",
  "product": "Break Wave",
  "date": "2026-01-12",
  "number": "K252913",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K252913"
 },
 {
  "company": "CMR Surgical",
  "action": "Device cleared (510(k))",
  "product": "Versius Surgical System (Versius Plus)",
  "date": "2025-12-16",
  "number": "K252111",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K252111"
 },
 {
  "company": "Cresilon",
  "action": "Device cleared (510(k))",
  "product": "TRAUMAGEL® 2.0 Hemostatic Gel",
  "date": "2025-12-12",
  "number": "K253609",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K253609"
 },
 {
  "company": "Zeta Surgical",
  "action": "Device cleared (510(k))",
  "product": "Zeta Navigation System (ZNS131-US)",
  "date": "2025-10-10",
  "number": "K251927",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K251927"
 },
 {
  "company": "Visby Medical",
  "action": "Device cleared (510(k))",
  "product": "Visby Medical Men's Sexual Health Test",
  "date": "2025-10-01",
  "number": "K251501",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K251501"
 },
 {
  "company": "Biolinq",
  "action": "New kind of device allowed (De Novo)",
  "product": "Biolinq Shine Autonomous Time-in-Range Microsensor",
  "date": "2025-09-23",
  "number": "DEN240080",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/denovo.cfm?id=DEN240080"
 },
 {
  "company": "Mendaera",
  "action": "Device cleared (510(k))",
  "product": "Mendaera Guidance System",
  "date": "2025-07-02",
  "number": "K250524",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K250524"
 },
 {
  "company": "Precision Neuroscience",
  "action": "Device cleared (510(k))",
  "product": "Layer 7-T",
  "date": "2025-03-30",
  "number": "K242618",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K242618"
 },
 {
  "company": "Visby Medical",
  "action": "New kind of device allowed (De Novo)",
  "product": "Visby Medical Women's Sexual Health Test",
  "date": "2025-03-28",
  "number": "DEN240020",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/denovo.cfm?id=DEN240020"
 },
 {
  "company": "Visby Medical",
  "action": "Device cleared (510(k))",
  "product": "Visby Medical Respiratory Health Test",
  "date": "2025-02-19",
  "number": "K242526",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K242526"
 },
 {
  "company": "Cala Health",
  "action": "Device cleared (510(k))",
  "product": "Cala kIQ",
  "date": "2025-01-16",
  "number": "K243848",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K243848"
 },
 {
  "company": "Cala Health",
  "action": "Device cleared (510(k))",
  "product": "Cala kIQ",
  "date": "2024-11-22",
  "number": "K242259",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K242259"
 },
 {
  "company": "HistoSonics",
  "action": "Device cleared (510(k))",
  "product": "Edison System",
  "date": "2024-10-30",
  "number": "K241902",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K241902"
 },
 {
  "company": "SonoMotion",
  "action": "New kind of device allowed (De Novo)",
  "product": "Stone Clear (SC-LP9-01)",
  "date": "2024-10-30",
  "number": "DEN230082",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/denovo.cfm?id=DEN230082"
 },
 {
  "company": "CMR Surgical",
  "action": "New kind of device allowed (De Novo)",
  "product": "Versius Surgical System",
  "date": "2024-10-11",
  "number": "DEN230078",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/denovo.cfm?id=DEN230078"
 },
 {
  "company": "Zeta Surgical",
  "action": "Device cleared (510(k))",
  "product": "Zeta Cranial Navigation System (ZNS131-US)",
  "date": "2024-10-04",
  "number": "K242351",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K242351"
 },
 {
  "company": "Cresilon",
  "action": "Device cleared (510(k))",
  "product": "TRAUMAGEL®",
  "date": "2024-08-14",
  "number": "K240713",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K240713"
 },
 {
  "company": "HistoSonics",
  "action": "Device cleared (510(k))",
  "product": "Edison System",
  "date": "2024-03-13",
  "number": "K233466",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K233466"
 },
 {
  "company": "Zeta Surgical",
  "action": "Device cleared (510(k))",
  "product": "Zeta Cranial Navigation System (ZNS131-US)",
  "date": "2024-01-10",
  "number": "K233903",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K233903"
 },
 {
  "company": "HistoSonics",
  "action": "New kind of device allowed (De Novo)",
  "product": "Edison System",
  "date": "2023-10-06",
  "number": "DEN220087",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/denovo.cfm?id=DEN220087"
 },
 {
  "company": "Zeta Surgical",
  "action": "Device cleared (510(k))",
  "product": "Zeta Cranial Navigation System",
  "date": "2023-09-08",
  "number": "K230661",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K230661"
 },
 {
  "company": "Activ Surgical",
  "action": "Device cleared (510(k))",
  "product": "ActivSight Intraoperative Imaging System",
  "date": "2023-08-02",
  "number": "K231344",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K231344"
 },
 {
  "company": "Cresilon",
  "action": "Device cleared (510(k))",
  "product": "Cresilon Hemostatic Gel, CHG, Cresilon Hemostatic Gel (CHG)",
  "date": "2023-06-28",
  "number": "K213652",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K213652"
 },
 {
  "company": "Visby Medical",
  "action": "Device cleared (510(k))",
  "product": "Visby Medical Sexual Health Test",
  "date": "2023-03-07",
  "number": "K220407",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K220407"
 },
 {
  "company": "Cala Health",
  "action": "Device cleared (510(k))",
  "product": "Cala kIQ",
  "date": "2022-11-22",
  "number": "K222237",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K222237"
 },
 {
  "company": "Cala Health",
  "action": "Device cleared (510(k))",
  "product": "Cala Trio",
  "date": "2021-10-05",
  "number": "K203288",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K203288"
 },
 {
  "company": "Visby Medical",
  "action": "Device cleared (510(k))",
  "product": "Visby Medical Sexual Health",
  "date": "2021-08-26",
  "number": "K200748",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K200748"
 },
 {
  "company": "Activ Surgical",
  "action": "Device cleared (510(k))",
  "product": "ActivSight Intraoperative Imaging System",
  "date": "2021-04-08",
  "number": "K203550",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K203550"
 },
 {
  "company": "Cala Health",
  "action": "Device cleared (510(k))",
  "product": "External upper limb tremor stimulator",
  "date": "2018-10-25",
  "number": "K182706",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K182706"
 },
 {
  "company": "Cala Health",
  "action": "New kind of device allowed (De Novo)",
  "product": "Cala ONE",
  "date": "2018-04-26",
  "number": "DEN170028",
  "url": "https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/denovo.cfm?id=DEN170028"
 }
];
