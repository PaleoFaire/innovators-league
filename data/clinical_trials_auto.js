// ClinicalTrials.gov, read 2027-01-01. Written by scripts/fetch_clinical_trials.py
const CLINICAL_TRIALS = [
 {
  "company": "Neuralink",
  "nctId": "NCT07990801",
  "title": "Safety and Effectiveness of the Neuralink N1 Brain-Computer Interface for Neural Control of External Devices",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-11",
  "completionDate": "2028-12",
  "firstPosted": "2026-12-14",
  "lastUpdated": "2026-12-22",
  "enrollment": 20,
  "conditions": [
   "Amyotrophic Lateral Sclerosis"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT07990801"
 },
 {
  "company": "Tessera Therapeutics",
  "nctId": "NCT07227207",
  "title": "A Study of TSRA-196 in Adults With PiZZ Alpha-1 Antitrypsin Deficiency (AATD)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2026-04-21",
  "completionDate": "2029-03",
  "firstPosted": "2025-11-12",
  "lastUpdated": "2026-12-18",
  "enrollment": 72,
  "conditions": [
   "Alpha-1 Antitrypsin Deficiency (AATD)"
  ],
  "sponsor": "Tessera Therapeutics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07227207"
 },
 {
  "company": "Octant",
  "nctId": "NCT07408232",
  "title": "A Phase 1/2 Study in Healthy Volunteers and Participants With Autosomal Dominant Retinitis Pigmentosa (RHO-adRP)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2026-03-10",
  "completionDate": "2028-11-01",
  "firstPosted": "2026-02-13",
  "lastUpdated": "2026-12-17",
  "enrollment": 18,
  "conditions": [
   "Retinitis Pigmentosa"
  ],
  "sponsor": "Octant, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07408232"
 },
 {
  "company": "Ossium Health",
  "nctId": "NCT05589896",
  "title": "A First-in-Human Study of HLA-Partially to Fully Matched Allogenic Cryopreserved Deceased Donor Bone Marrow Transplantation for Patients With Hematologic Malignancies",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2024-08-16",
  "completionDate": "2026-07-14",
  "firstPosted": "2022-10-21",
  "lastUpdated": "2026-12-17",
  "enrollment": 12,
  "conditions": [
   "Acute Leukemia",
   "Acute Lymphoblastic Leukemia",
   "Acute Myeloid Leukemia",
   "Acute Biphenotypic Leukemia"
  ],
  "sponsor": "Ossium Health, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05589896"
 },
 {
  "company": "Recursion Pharmaceuticals",
  "nctId": "NCT07819136",
  "title": "REC-7735 in Participants With Solid Tumors",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2026-12",
  "completionDate": "2031-01",
  "firstPosted": "2026-09-14",
  "lastUpdated": "2026-12-15",
  "enrollment": 90,
  "conditions": [
   "Solid Tumors"
  ],
  "sponsor": "Recursion Pharmaceuticals Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07819136"
 },
 {
  "company": "Biolinq",
  "nctId": "NCT07995845",
  "title": "A Real-World Study of GLP-1 RA Treatment Persistence in Patients With Non-insulin Treated T2Ds Using Biolinq Shine™",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-10-02",
  "completionDate": "2027-08",
  "firstPosted": "2026-12-15",
  "lastUpdated": "2026-12-15",
  "enrollment": 300,
  "conditions": [
   "Non Insulin Using Type 2 Diabetes"
  ],
  "sponsor": "Biolinq Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07995845"
 },
 {
  "company": "Biolinq",
  "nctId": "NCT07995858",
  "title": "A Real-World Study of GLP-1 RA Treatment Persistence in Patients Using Semagultide Tablets for Weight Management With Biolinq Shine™",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-12-01",
  "completionDate": "2027-08",
  "firstPosted": "2026-12-15",
  "lastUpdated": "2026-12-15",
  "enrollment": 300,
  "conditions": [
   "Obesity"
  ],
  "sponsor": "Biolinq Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07995858"
 },
 {
  "company": "Recursion Pharmaceuticals",
  "nctId": "NCT05130866",
  "title": "Efficacy and Safety of REC-2282 in Patients With Progressive Neurofibromatosis Type 2 (NF2) Mutated Meningiomas",
  "status": "TERMINATED",
  "whyStopped": "Study was terminated due to sponsor decision. This decision was not related to safety concerns with REC-2282.",
  "phase": "PHASE2, PHASE3",
  "startDate": "2022-06-20",
  "completionDate": "2025-08-18",
  "firstPosted": "2021-11-23",
  "lastUpdated": "2026-12-14",
  "enrollment": 25,
  "conditions": [
   "Neurofibromatosis Type 2"
  ],
  "sponsor": "Recursion Pharmaceuticals Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05130866"
 },
 {
  "company": "Eikon Therapeutics",
  "nctId": "NCT04819373",
  "title": "BDB001-201: A Clinical Study of BDB001 in Patients With PD-(L)1 Refractory Solid Tumors",
  "status": "TERMINATED",
  "whyStopped": "Study Termination by Sponsor decision",
  "phase": "PHASE2",
  "startDate": "2021-08-30",
  "completionDate": "2023-04-01",
  "firstPosted": "2021-03-29",
  "lastUpdated": "2026-12-11",
  "enrollment": 1,
  "conditions": [
   "Tumor, Solid"
  ],
  "sponsor": "Eikon Therapeutics",
  "url": "https://clinicaltrials.gov/study/NCT04819373"
 },
 {
  "company": "HistoSonics",
  "nctId": "NCT05820087",
  "title": "The HistoSonics Edison™ System for Treatment of Primary Solid Renal Tumors Using Histotripsy (#HOPE4KIDNEY)",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-01-04",
  "completionDate": "2025-09-04",
  "firstPosted": "2023-04-19",
  "lastUpdated": "2026-12-11",
  "enrollment": 67,
  "conditions": [
   "Renal Cancer",
   "Tumor, Solid",
   "Kidney Cancer",
   "Tumor"
  ],
  "sponsor": "HistoSonics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05820087"
 },
 {
  "company": "Eikon Therapeutics",
  "nctId": "NCT07365319",
  "title": "A Safety and Efficacy Study of EIK1001 in Combination With Pembrolizumab and Chemotherapy in Participants With Stage 4 Non-Small Cell Lung Cancer.",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2, PHASE3",
  "startDate": "2026-06-15",
  "completionDate": "2035-12-31",
  "firstPosted": "2026-01-26",
  "lastUpdated": "2026-12-10",
  "enrollment": 750,
  "conditions": [
   "Non Small Cell Lung Cancer (Squamous or Non Squamous)",
   "Stage 4 NSCLC"
  ],
  "sponsor": "Eikon Therapeutics",
  "url": "https://clinicaltrials.gov/study/NCT07365319"
 },
 {
  "company": "HistoSonics",
  "nctId": "NCT07214675",
  "title": "The Edison System for Treatment of Benign Prostatic Hyperplasia (BPH) Using Histotripsy",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-03-20",
  "completionDate": "2027-05",
  "firstPosted": "2025-10-09",
  "lastUpdated": "2026-12-10",
  "enrollment": 80,
  "conditions": [
   "Benign Prostatic Hyperplasia"
  ],
  "sponsor": "HistoSonics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07214675"
 },
 {
  "company": "Kanvas Biosciences",
  "nctId": "NCT07910942",
  "title": "A Phase 1 Trial of KAN-001 With Pembrolizumab, With or Without Chemotherapy, in Participants With PD-L1-Positive Non-Small Cell Lung Cancer",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1",
  "startDate": "2026-12",
  "completionDate": "2029-12",
  "firstPosted": "2026-11-02",
  "lastUpdated": "2026-12-08",
  "enrollment": 40,
  "conditions": [
   "Non-Small Cell Lung Cancer"
  ],
  "sponsor": "Kanvas Biosciences",
  "url": "https://clinicaltrials.gov/study/NCT07910942"
 },
 {
  "company": "Science Corporation",
  "nctId": "NCT04676854",
  "title": "Restoration of Central Vision With the PRIMA System in Patients With Atrophic AMD",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2020-11-24",
  "completionDate": "2024-02-01",
  "firstPosted": "2020-12-21",
  "lastUpdated": "2026-12-04",
  "enrollment": 38,
  "conditions": [
   "Geographic Atrophy"
  ],
  "sponsor": "Science Corporation",
  "url": "https://clinicaltrials.gov/study/NCT04676854"
 },
 {
  "company": "Recursion Pharmaceuticals",
  "nctId": "NCT05552755",
  "title": "Evaluate REC-4881 in Participants With Familial Adenomatous Polyposis (FAP)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2023-07-10",
  "completionDate": "2027-06",
  "firstPosted": "2022-09-23",
  "lastUpdated": "2026-12-04",
  "enrollment": 67,
  "conditions": [
   "Familial Adenomatous Polyposis"
  ],
  "sponsor": "Recursion Pharmaceuticals Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05552755"
 },
 {
  "company": "Iambic Therapeutics",
  "nctId": "NCT07972458",
  "title": "A Phase 1/2 Study of IAM217 in Advanced/Metastatic Cancers",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2026-12",
  "completionDate": "2029-12",
  "firstPosted": "2026-12-03",
  "lastUpdated": "2026-12-03",
  "enrollment": 206,
  "conditions": [
   "Advanced and/or Metastatic Solid Cancers",
   "Triple Negative Breast Cancer (TNBC)",
   "Uterine Carcinosarcoma",
   "HPV-negative Head and Neck Squamous Cell Carcinoma"
  ],
  "sponsor": "Iambic Therapeutics, Inc",
  "url": "https://clinicaltrials.gov/study/NCT07972458"
 },
 {
  "company": "SonoMotion",
  "nctId": "NCT03811171",
  "title": "Break Wave(TM) Extracorporeal Lithotripter First-in-Human Study",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2019-08-20",
  "completionDate": "2028-01-30",
  "firstPosted": "2019-01-22",
  "lastUpdated": "2026-12-03",
  "enrollment": 70,
  "conditions": [
   "Renal Calculi",
   "Urinary Calculi"
  ],
  "sponsor": "SonoMotion",
  "url": "https://clinicaltrials.gov/study/NCT03811171"
 },
 {
  "company": "HistoSonics",
  "nctId": "NCT06486454",
  "title": "Real-world Evaluation of the HistoSonics Edison System for Treatment of Liver Tumors Across Multidisciplinary Users (BOOMBOX: Master Study)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-10-14",
  "completionDate": "2034-11",
  "firstPosted": "2024-07-03",
  "lastUpdated": "2026-12-01",
  "enrollment": 5000,
  "conditions": [
   "Liver Neoplasms",
   "Primary Liver Cancer",
   "Secondary Liver Cancer",
   "Tumor Liver"
  ],
  "sponsor": "HistoSonics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06486454"
 },
 {
  "company": "Axoft",
  "nctId": "NCT07953036",
  "title": "Feasibility Trial Using a Novel Depth Electrode Subchronic System in Subjects With DoC",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2027-02",
  "completionDate": "2027-10",
  "firstPosted": "2026-11-23",
  "lastUpdated": "2026-11-27",
  "enrollment": 10,
  "conditions": [
   "Disorders of Consciousness"
  ],
  "sponsor": "Axoft, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07953036"
 },
 {
  "company": "HistoSonics",
  "nctId": "NCT06282809",
  "title": "The HistoSonics Edison™ System for Treatment of Pancreatic Adenocarcinoma Using Histotripsy",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-12-10",
  "completionDate": "2028-03",
  "firstPosted": "2024-02-28",
  "lastUpdated": "2026-11-27",
  "enrollment": 80,
  "conditions": [
   "Pancreas Cancer",
   "Adenocarcinoma of the Pancreas",
   "Pancreatic Cancer",
   "Tumor of Pancreas"
  ],
  "sponsor": "HistoSonics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06282809"
 },
 {
  "company": "HistoSonics",
  "nctId": "NCT04573881",
  "title": "The HistoSonics System for Treatment of Primary and Metastatic Liver Tumors Using Histotripsy (#HOPE4LIVER EU/UK)",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2021-06-04",
  "completionDate": "2022-09-29",
  "firstPosted": "2020-10-05",
  "lastUpdated": "2026-11-25",
  "enrollment": 24,
  "conditions": [
   "Liver Neoplasms",
   "Hepatocellular Carcinoma",
   "Liver Metastases"
  ],
  "sponsor": "HistoSonics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT04573881"
 },
 {
  "company": "HistoSonics",
  "nctId": "NCT04572633",
  "title": "The HistoSonics System for Treatment of Primary and Metastatic Liver Tumors Using Histotripsy",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2021-01-27",
  "completionDate": "2023-01-09",
  "firstPosted": "2020-10-01",
  "lastUpdated": "2026-11-25",
  "enrollment": 47,
  "conditions": [
   "Liver Neoplasms",
   "Hepatocellular Carcinoma",
   "Liver Metastases"
  ],
  "sponsor": "HistoSonics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT04572633"
 },
 {
  "company": "Neuralink",
  "nctId": "NCT06429735",
  "title": "Precise Robotically IMplanted Brain-Computer InterfacE",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-01-09",
  "completionDate": "2027-09",
  "firstPosted": "2024-05-28",
  "lastUpdated": "2026-11-24",
  "enrollment": 15,
  "conditions": [
   "Tetraplegia/Tetraparesis",
   "Quadriplegia",
   "Cervical Spinal Cord Injury",
   "Amyotrophic Lateral Sclerosis"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT06429735"
 },
 {
  "company": "Ossium Health",
  "nctId": "NCT07145411",
  "title": "HPC Offered for PRESERVE Expansion",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-06-27",
  "completionDate": "2027-08",
  "firstPosted": "2025-08-28",
  "lastUpdated": "2026-11-23",
  "enrollment": 10,
  "conditions": [
   "Bone Marrow Transplant (BMT)"
  ],
  "sponsor": "Ossium Health, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07145411"
 },
 {
  "company": "Recursion Pharmaceuticals",
  "nctId": "NCT06678659",
  "title": "A Study of REC-1245 in Participants With Unresectable, Locally Advanced, or Metastatic Cancer",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2024-11-21",
  "completionDate": "2029-07",
  "firstPosted": "2024-11-07",
  "lastUpdated": "2026-11-19",
  "enrollment": 310,
  "conditions": [
   "Unresectable",
   "Locally Advanced",
   "Metastatic Cancers",
   "Relapsed/Refractory Lymphomas"
  ],
  "sponsor": "Recursion Pharmaceuticals Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06678659"
 },
 {
  "company": "Strand Therapeutics",
  "nctId": "NCT06249048",
  "title": "Phase 1/2 Study of Intratumoral Injection of STX-001 in Advanced Solid Tumors as Monotherapy or in Combination With Pembrolizumab",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2024-05-03",
  "completionDate": "2026-06-17",
  "firstPosted": "2024-02-08",
  "lastUpdated": "2026-11-19",
  "enrollment": 39,
  "conditions": [
   "Advanced Solid Tumor"
  ],
  "sponsor": "Strand Therapeutics Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06249048"
 },
 {
  "company": "Iambic Therapeutics",
  "nctId": "NCT06253871",
  "title": "A Phase 1/2 Study of IAM1363 in HER2 Cancers",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2024-03-25",
  "completionDate": "2028-10",
  "firstPosted": "2024-02-12",
  "lastUpdated": "2026-11-17",
  "enrollment": 463,
  "conditions": [
   "HER2 Mutation-Related Tumors",
   "HER2",
   "HER2-positive Breast Cancer",
   "HER2 + Breast Cancer"
  ],
  "sponsor": "Iambic Therapeutics, Inc",
  "url": "https://clinicaltrials.gov/study/NCT06253871"
 },
 {
  "company": "Neuralink",
  "nctId": "NCT06710626",
  "title": "Control of Assistive Devices Via Brain-Computer Interface Technology",
  "status": "ENROLLING_BY_INVITATION",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-11-25",
  "completionDate": "2031-05-25",
  "firstPosted": "2024-11-29",
  "lastUpdated": "2026-11-13",
  "enrollment": 3,
  "conditions": [
   "Tetraplegia/Tetraparesis",
   "Amyotrophic Lateral Sclerosis (ALS)",
   "Quadriplegia",
   "Spinal Cord Injury (SCI)"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT06710626"
 },
 {
  "company": "Neuralink",
  "nctId": "NCT07929792",
  "title": "An Early Feasibility Study of a Robotically Implanted Brain-Computer Interface for Neural Control of External Devices in Spinal Cord Injury, Amyotrophic Lateral Sclerosis, and Chronic Ischemic Stroke",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-11",
  "completionDate": "2027-11",
  "firstPosted": "2026-11-10",
  "lastUpdated": "2026-11-12",
  "enrollment": 10,
  "conditions": [
   "Spinal Cord Injury",
   "Amyotrophic Lateral Sclerosis",
   "Chronic Ischemic Stroke",
   "Tetraplegia/Tetraparesis"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT07929792"
 },
 {
  "company": "Neuralink",
  "nctId": "NCT07224256",
  "title": "VOICE: An Early Feasibility Study of a Precise Robotically Implanted Brain-Computer Interface for Communication Restoration",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-10-03",
  "completionDate": "2028-10",
  "firstPosted": "2025-11-04",
  "lastUpdated": "2026-11-10",
  "enrollment": 6,
  "conditions": [
   "Tetraplegia/Tetraparesis",
   "Quadriplegia",
   "Cervical Spinal Cord Injury",
   "Amyotrophic Lateral Sclerosis"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT07224256"
 },
 {
  "company": "TISSIUM",
  "nctId": "NCT06042205",
  "title": "TISSIUM™ Atraumatic Hernia Repair System (TAHRS) Pilot Study",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2023-07-04",
  "completionDate": "2026-07-04",
  "firstPosted": "2023-09-18",
  "lastUpdated": "2026-11-10",
  "enrollment": 78,
  "conditions": [
   "Hernia"
  ],
  "sponsor": "Tissium",
  "url": "https://clinicaltrials.gov/study/NCT06042205"
 },
 {
  "company": "Synchron",
  "nctId": "NCT07533903",
  "title": "Functional Outcomes and Control Using Synchron BCI - Australia",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-05-22",
  "completionDate": "2026-09-22",
  "firstPosted": "2026-04-16",
  "lastUpdated": "2026-11-06",
  "enrollment": 10,
  "conditions": [
   "Neurologic Disorder",
   "Neurologic Diseases",
   "MND (Motor Neurone DIsease)",
   "Motor Neuron Disease"
  ],
  "sponsor": "Synchron, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07533903"
 },
 {
  "company": "Synchron",
  "nctId": "NCT07446114",
  "title": "Functional Outcomes and Control Using Synchron BCI - Canada",
  "status": "TERMINATED",
  "whyStopped": "Insufficient recruitment",
  "phase": "",
  "startDate": "2026-03-18",
  "completionDate": "2026-09-25",
  "firstPosted": "2026-03-03",
  "lastUpdated": "2026-11-06",
  "enrollment": 1,
  "conditions": [
   "Neurologic Disorder",
   "ALS",
   "Motor Neuron Disease"
  ],
  "sponsor": "Synchron, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07446114"
 },
 {
  "company": "Synchron",
  "nctId": "NCT07543367",
  "title": "INdependence Through Endovascular Neuroprosthetic Technology (INTENT): an Early Feasibility Study",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-05-07",
  "completionDate": "2027-01",
  "firstPosted": "2026-04-21",
  "lastUpdated": "2026-11-05",
  "enrollment": 10,
  "conditions": [
   "Neurological Disorder",
   "ALS (Amyotrophic Lateral Sclerosis)",
   "Motor Neuron Disease",
   "ALS - Amyotrophic Lateral Sclerosis"
  ],
  "sponsor": "Synchron, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07543367"
 },
 {
  "company": "Eikon Therapeutics",
  "nctId": "NCT07262619",
  "title": "EIK1005-002: A Clinical Research Study Evaluating EIK1005, a Werner Helicase Inhibitor, as Monotherapy and in Combination With Pembrolizumab in Participants With Advanced Solid Tumors Including Microsatellite Instability High (MSI-H) Tumors",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2026-01-20",
  "completionDate": "2029-03",
  "firstPosted": "2025-12-03",
  "lastUpdated": "2026-10-30",
  "enrollment": 160,
  "conditions": [
   "Advanced Solid Tumors",
   "MSI-H or dMMR Advanced Solid Tumors",
   "MSI-H/dMMR Gastric Cancer",
   "MSI-H/dMMR Colorectal Cancer"
  ],
  "sponsor": "Eikon Therapeutics",
  "url": "https://clinicaltrials.gov/study/NCT07262619"
 },
 {
  "company": "Strand Therapeutics",
  "nctId": "NCT07751042",
  "title": "Phase 1/2 Study of Intravenous Injection of STX-003 in Advanced Solid Tumors as Monotherapy or in Combination With Pembrolizumab",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2026-06-30",
  "completionDate": "2030-07-17",
  "firstPosted": "2026-08-06",
  "lastUpdated": "2026-10-27",
  "enrollment": 220,
  "conditions": [
   "Advanced Solid Tumor"
  ],
  "sponsor": "Strand Therapeutics Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07751042"
 },
 {
  "company": "restor3d",
  "nctId": "NCT07563803",
  "title": "The restor3d Outcomes Registry",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-10-15",
  "completionDate": "2032-10-15",
  "firstPosted": "2026-05-04",
  "lastUpdated": "2026-10-27",
  "enrollment": 2250,
  "conditions": [
   "Joint Replacement",
   "Arthropathy"
  ],
  "sponsor": "Restor3D",
  "url": "https://clinicaltrials.gov/study/NCT07563803"
 },
 {
  "company": "Virtual Incision",
  "nctId": "NCT04703829",
  "title": "Virtual Incision Robotically Assisted Surgical Device Use in Minimally Invasive Colectomy",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2021-08-09",
  "completionDate": "2023-02-15",
  "firstPosted": "2021-01-11",
  "lastUpdated": "2026-10-27",
  "enrollment": 30,
  "conditions": [
   "Colon Cancer",
   "Colon Polyp",
   "Diverticular Diseases",
   "Inflammatory Bowel Diseases"
  ],
  "sponsor": "Virtual Incision Corporation",
  "url": "https://clinicaltrials.gov/study/NCT04703829"
 },
 {
  "company": "Alto Neuroscience",
  "nctId": "NCT05922878",
  "title": "Study of ALTO-300 in MDD",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2023-06-08",
  "completionDate": "2026-12",
  "firstPosted": "2023-06-28",
  "lastUpdated": "2026-10-26",
  "enrollment": 325,
  "conditions": [
   "Major Depressive Disorder"
  ],
  "sponsor": "Alto Neuroscience",
  "url": "https://clinicaltrials.gov/study/NCT05922878"
 },
 {
  "company": "Alto Neuroscience",
  "nctId": "NCT07553637",
  "title": "ALTO-207 in Adults With Treatment-resistant Depression (TRD)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2026-05-20",
  "completionDate": "2027-11",
  "firstPosted": "2026-04-28",
  "lastUpdated": "2026-10-26",
  "enrollment": 178,
  "conditions": [
   "Treatment-resistant Depression (TRD)"
  ],
  "sponsor": "Alto Neuroscience",
  "url": "https://clinicaltrials.gov/study/NCT07553637"
 },
 {
  "company": "Recursion Pharmaceuticals",
  "nctId": "NCT05085561",
  "title": "The Symptomatic Cerebral Cavernous Malformation Trial of REC-994",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2022-03-17",
  "completionDate": "2025-06-30",
  "firstPosted": "2021-10-20",
  "lastUpdated": "2026-10-22",
  "enrollment": 62,
  "conditions": [
   "Cerebral Cavernous Malformation"
  ],
  "sponsor": "Recursion Pharmaceuticals Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05085561"
 },
 {
  "company": "Cala Health",
  "nctId": "NCT05662059",
  "title": "Respiratory-gated Auricular Vagal Afferent Nerve Stimulation (RAVANS) Study in Ulcerative Colitis",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2023-01-12",
  "completionDate": "2026-04-15",
  "firstPosted": "2022-12-22",
  "lastUpdated": "2026-10-22",
  "enrollment": 30,
  "conditions": [
   "Ulcerative Colitis"
  ],
  "sponsor": "Cala Health, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05662059"
 },
 {
  "company": "Cala Health",
  "nctId": "NCT05540626",
  "title": "RWE Study Utilizing the Cala Trio Device in Patients With Essential Tremor",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2021-04-08",
  "completionDate": "2024-03-01",
  "firstPosted": "2022-09-14",
  "lastUpdated": "2026-10-21",
  "enrollment": 276,
  "conditions": [
   "Essential Tremor"
  ],
  "sponsor": "Cala Health, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05540626"
 },
 {
  "company": "Cala Health",
  "nctId": "NCT05653583",
  "title": "Peripheral Nerve Stimulation Therapy for Atrial Fibrillation",
  "status": "TERMINATED",
  "whyStopped": "The Sponsor and Principal Investigator have mutually agreed to initiate study closure due to prolonged recruitment challenges that have prevented the trial from meeting its enrollment milestones within the projected study timeline.",
  "phase": "",
  "startDate": "2023-03-08",
  "completionDate": "2025-09-24",
  "firstPosted": "2022-12-16",
  "lastUpdated": "2026-10-21",
  "enrollment": 15,
  "conditions": [
   "Atrial Fibrillation"
  ],
  "sponsor": "Cala Health, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05653583"
 },
 {
  "company": "Cognixion",
  "nctId": "NCT07871071",
  "title": "Brain-Computer Interface Communication Device for People With ALS",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-11-15",
  "completionDate": "2028-04",
  "firstPosted": "2026-10-13",
  "lastUpdated": "2026-10-16",
  "enrollment": 30,
  "conditions": [
   "Amyotrophic Lateral Sclerosis"
  ],
  "sponsor": "Cognixion",
  "url": "https://clinicaltrials.gov/study/NCT07871071"
 },
 {
  "company": "CMR Surgical",
  "nctId": "NCT07761299",
  "title": "Versius Robotic Surgery in the NHS: A Multi-Specialty Retrospective Study",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-09-22",
  "completionDate": "2027-12",
  "firstPosted": "2026-08-12",
  "lastUpdated": "2026-10-16",
  "enrollment": 1200,
  "conditions": [
   "Robotic-assisted Soft-tissue Surgery"
  ],
  "sponsor": "CMR Surgical Ltd",
  "url": "https://clinicaltrials.gov/study/NCT07761299"
 },
 {
  "company": "Alto Neuroscience",
  "nctId": "NCT06656416",
  "title": "ALTO-100 in Bipolar Disorder With Depression (BD-D)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2024-10-02",
  "completionDate": "2027-09",
  "firstPosted": "2024-10-24",
  "lastUpdated": "2026-10-13",
  "enrollment": 200,
  "conditions": [
   "Bipolar Disorder I or II With a Major Depressive Episode"
  ],
  "sponsor": "Alto Neuroscience",
  "url": "https://clinicaltrials.gov/study/NCT06656416"
 },
 {
  "company": "TISSIUM",
  "nctId": "NCT07277946",
  "title": "AtraUmatic Laparoscopic HerNia Repair Clinical Investigation to Evaluate the Safety and Performance of The ECLIPSIUM System for Mesh Fixation IDE",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-05-14",
  "completionDate": "2026-12",
  "firstPosted": "2025-12-11",
  "lastUpdated": "2026-10-09",
  "enrollment": 240,
  "conditions": [
   "Hernia"
  ],
  "sponsor": "Tissium",
  "url": "https://clinicaltrials.gov/study/NCT07277946"
 },
 {
  "company": "Eikon Therapeutics",
  "nctId": "NCT06697301",
  "title": "Safety and Efficacy of EIK1001 in Combo With Pembro Versus Placebo and Pembro as First-Line Therapy in Patients With Advanced Melanoma.",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2, PHASE3",
  "startDate": "2025-05-22",
  "completionDate": "2035-12",
  "firstPosted": "2024-11-20",
  "lastUpdated": "2026-10-06",
  "enrollment": 740,
  "conditions": [
   "Advanced Melanoma"
  ],
  "sponsor": "Eikon Therapeutics",
  "url": "https://clinicaltrials.gov/study/NCT06697301"
 },
 {
  "company": "Virtual Incision",
  "nctId": "NCT06856707",
  "title": "MIRA Registry Study: Post Market Surveillance Using the MIRA Surgical System",
  "status": "ENROLLING_BY_INVITATION",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-04-30",
  "completionDate": "2028-05-28",
  "firstPosted": "2025-03-04",
  "lastUpdated": "2026-10-05",
  "enrollment": 100,
  "conditions": [
   "Colon Procedures",
   "Bowel Resection"
  ],
  "sponsor": "Virtual Incision Corporation",
  "url": "https://clinicaltrials.gov/study/NCT06856707"
 },
 {
  "company": "TISSIUM",
  "nctId": "NCT07756489",
  "title": "SECURE Post-Market Study",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-10",
  "completionDate": "2028-04",
  "firstPosted": "2026-08-10",
  "lastUpdated": "2026-10-01",
  "enrollment": 65,
  "conditions": [
   "Digital Nerve Injury"
  ],
  "sponsor": "Tissium",
  "url": "https://clinicaltrials.gov/study/NCT07756489"
 },
 {
  "company": "CMR Surgical",
  "nctId": "NCT07316517",
  "title": "Versius Clinical Study in Robot Assisted Inguinal Hernia Repair Surgery",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-07-22",
  "completionDate": "2026-11",
  "firstPosted": "2026-01-05",
  "lastUpdated": "2026-09-28",
  "enrollment": 30,
  "conditions": [
   "Robotic Assisted Inguinal Hernia Repair"
  ],
  "sponsor": "CMR Surgical Ltd",
  "url": "https://clinicaltrials.gov/study/NCT07316517"
 },
 {
  "company": "Nucleus Genomics",
  "nctId": "NCT07841769",
  "title": "Polygenic Embryo Selection",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-10-01",
  "completionDate": "2029-09-30",
  "firstPosted": "2026-09-25",
  "lastUpdated": "2026-09-25",
  "enrollment": 2000,
  "conditions": [
   "Polygenic Score"
  ],
  "sponsor": "Nucleus Genomics Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07841769"
 },
 {
  "company": "eGenesis",
  "nctId": "NCT07429838",
  "title": "RENEW: Study of Porcine Liver Support in Participants With Acute-on-Chronic Liver Failure",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2026-10",
  "completionDate": "2027-12",
  "firstPosted": "2026-02-24",
  "lastUpdated": "2026-09-21",
  "enrollment": 20,
  "conditions": [
   "Acute on Chronic Liver Failure (ACLF)",
   "Hepatic Encephalopathy (HE)"
  ],
  "sponsor": "eGenesis, INC",
  "url": "https://clinicaltrials.gov/study/NCT07429838"
 },
 {
  "company": "CMR Surgical",
  "nctId": "NCT07096856",
  "title": "Post Market Clinical Study to Evaluate the Performance of the Versius Surgical System",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-03-23",
  "completionDate": "2027-03-30",
  "firstPosted": "2025-07-31",
  "lastUpdated": "2026-09-11",
  "enrollment": 100,
  "conditions": [
   "Cholecystectomy, Robotic"
  ],
  "sponsor": "CMR Surgical Ltd",
  "url": "https://clinicaltrials.gov/study/NCT07096856"
 },
 {
  "company": "HistoSonics",
  "nctId": "NCT05432232",
  "title": "The HistoSonics Investigational System for Treatment of Primary Solid Renal Tumors Using Histotripsy",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2023-03-23",
  "completionDate": "2024-12-28",
  "firstPosted": "2022-06-27",
  "lastUpdated": "2026-09-11",
  "enrollment": 20,
  "conditions": [
   "Renal Cancer",
   "Tumor, Solid",
   "Kidney Cancer",
   "Tumor"
  ],
  "sponsor": "HistoSonics, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05432232"
 },
 {
  "company": "CMR Surgical",
  "nctId": "NCT06539442",
  "title": "Versius Paediatrics Study",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-07-08",
  "completionDate": "2027-01-01",
  "firstPosted": "2024-08-06",
  "lastUpdated": "2026-09-10",
  "enrollment": 150,
  "conditions": [
   "Robotic Surgical Procedures in Pediatric Urology"
  ],
  "sponsor": "CMR Surgical Ltd",
  "url": "https://clinicaltrials.gov/study/NCT06539442"
 },
 {
  "company": "Ossium Health",
  "nctId": "NCT07710781",
  "title": "Study to Characterize Mismatched to Fully HLA-Matched Ossium HPC, Marrow and Living Donor Transplantation in Patients With Hematologic Malignancies",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-12-01",
  "completionDate": "2029-03-31",
  "firstPosted": "2026-07-17",
  "lastUpdated": "2026-09-10",
  "enrollment": 300,
  "conditions": [
   "Hematologic Malignancy",
   "Acute Leukemia",
   "Acute Lymphoblastic Leukemia",
   "Acute Myeloid Leukemia"
  ],
  "sponsor": "Ossium Health, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07710781"
 },
 {
  "company": "CMR Surgical",
  "nctId": "NCT07289295",
  "title": "Versius Gynecology Study",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-07-25",
  "completionDate": "2026-04-14",
  "firstPosted": "2025-12-17",
  "lastUpdated": "2026-09-09",
  "enrollment": 46,
  "conditions": [
   "Robotic Assisted Hysterectomy and/or Salpingo-oophorectomy"
  ],
  "sponsor": "CMR Surgical Ltd",
  "url": "https://clinicaltrials.gov/study/NCT07289295"
 },
 {
  "company": "Science Corporation",
  "nctId": "NCT07266584",
  "title": "Restoration of Central Vision With PRIMA in Patients With Photoreceptor Degeneration",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-04-22",
  "completionDate": "2029-03-01",
  "firstPosted": "2025-12-05",
  "lastUpdated": "2026-08-17",
  "enrollment": 5,
  "conditions": [
   "Stargardt Disease",
   "Retinitis Pigmentosa (RP)",
   "Inherited Retinal Degeneration"
  ],
  "sponsor": "Science Corporation",
  "url": "https://clinicaltrials.gov/study/NCT07266584"
 },
 {
  "company": "Science Corporation",
  "nctId": "NCT03392324",
  "title": "PRIMA US-Feasibility Study in Atrophic Dry AMD",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2018-04-26",
  "completionDate": "2026-05-20",
  "firstPosted": "2018-01-05",
  "lastUpdated": "2026-08-17",
  "enrollment": 5,
  "conditions": [
   "Dry Age-related Macular Degeneration"
  ],
  "sponsor": "Science Corporation",
  "url": "https://clinicaltrials.gov/study/NCT03392324"
 },
 {
  "company": "Visby Medical",
  "nctId": "NCT07659808",
  "title": "Clinical Evaluation of Visby Medical Men's Sexual Health Test",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-02-05",
  "completionDate": "2026-07-21",
  "firstPosted": "2026-06-22",
  "lastUpdated": "2026-08-14",
  "enrollment": 507,
  "conditions": [
   "Sexually Transmitted Diseases"
  ],
  "sponsor": "Visby Medical",
  "url": "https://clinicaltrials.gov/study/NCT07659808"
 },
 {
  "company": "Andromeda Surgical",
  "nctId": "NCT07741656",
  "title": "A Study of the Beacon Platform for Holmium Laser Enucleation of the Prostate (HoLEP)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-09-26",
  "completionDate": "2026-12-31",
  "firstPosted": "2026-08-03",
  "lastUpdated": "2026-08-03",
  "enrollment": 50,
  "conditions": [
   "BPH (Benign Prostatic Hyperplasia)",
   "HoLEP (Holmium Laser Enucleation of Prostate)"
  ],
  "sponsor": "Andromeda Surgical",
  "url": "https://clinicaltrials.gov/study/NCT07741656"
 },
 {
  "company": "ForSight Robotics",
  "nctId": "NCT07468409",
  "title": "JASPER™ Robotic Surgical System (Formerly Known as the ORYOM™ Robotic Surgical System) in Cataract Surgery",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-02-20",
  "completionDate": "2027-02",
  "firstPosted": "2026-03-12",
  "lastUpdated": "2026-07-24",
  "enrollment": 40,
  "conditions": [
   "Cataract"
  ],
  "sponsor": "ForSight Robotics Ltd",
  "url": "https://clinicaltrials.gov/study/NCT07468409"
 },
 {
  "company": "Phantom Neuro",
  "nctId": "NCT07325708",
  "title": "Evaluation of the Phantom X Implantable EMG Sensor System for Myoelectric Prosthesis Control",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-04-17",
  "completionDate": "2026-12",
  "firstPosted": "2026-01-08",
  "lastUpdated": "2026-06-24",
  "enrollment": 10,
  "conditions": [
   "Upper Limb Amputation Below Elbow (Injury)",
   "Wrist Disarticulation",
   "Transradial Amputation"
  ],
  "sponsor": "Phantom Neuro Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07325708"
 },
 {
  "company": "Eikon Therapeutics",
  "nctId": "NCT06253130",
  "title": "A First-in-human Study of PARP1 Selective Inhibitor, IMP1734, in Participants With Advanced Solid Tumors",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2023-12-11",
  "completionDate": "2027-06-01",
  "firstPosted": "2024-02-12",
  "lastUpdated": "2026-06-15",
  "enrollment": 156,
  "conditions": [
   "Advanced Solid Tumor"
  ],
  "sponsor": "Eikon Therapeutics",
  "url": "https://clinicaltrials.gov/study/NCT06253130"
 },
 {
  "company": "Eikon Therapeutics",
  "nctId": "NCT06246110",
  "title": "A Phase 2 Study of EIK1001 in Combo With Pembrolizumab and Chemotherapy in Patients With Stage 4 NSCLC",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2024-02-06",
  "completionDate": "2026-12",
  "firstPosted": "2024-02-07",
  "lastUpdated": "2026-05-28",
  "enrollment": 70,
  "conditions": [
   "NSCLC"
  ],
  "sponsor": "Eikon Therapeutics",
  "url": "https://clinicaltrials.gov/study/NCT06246110"
 },
 {
  "company": "SonoMotion",
  "nctId": "NCT05701098",
  "title": "SOUND Pivotal Trial - (Sonomotion stOne comminUtion resoNance ultrasounD)",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2023-10-09",
  "completionDate": "2025-06-18",
  "firstPosted": "2023-01-27",
  "lastUpdated": "2026-05-04",
  "enrollment": 64,
  "conditions": [
   "Kidney Stone",
   "Urolithiasis",
   "Nephrolithiasis",
   "Renal Calculi"
  ],
  "sponsor": "SonoMotion",
  "url": "https://clinicaltrials.gov/study/NCT05701098"
 },
 {
  "company": "Alto Neuroscience",
  "nctId": "NCT06391593",
  "title": "PD, PK, and Safety of ALTO-203 in Patients With MDD",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2024-03-25",
  "completionDate": "2025-04-14",
  "firstPosted": "2024-04-30",
  "lastUpdated": "2026-04-17",
  "enrollment": 69,
  "conditions": [
   "Major Depressive Disorder",
   "Anhedonia"
  ],
  "sponsor": "Alto Neuroscience",
  "url": "https://clinicaltrials.gov/study/NCT06391593"
 },
 {
  "company": "Paradromics",
  "nctId": "NCT07357428",
  "title": "Connect-One: Early Feasibility Study of Connexus® Brain-Computer Interface (BCI)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-03-31",
  "completionDate": "2027-05",
  "firstPosted": "2026-01-22",
  "lastUpdated": "2026-04-14",
  "enrollment": 2,
  "conditions": [
   "Amyotrophic Lateral Sclerosis",
   "Neuromuscular Disease",
   "Stroke",
   "Tetraplegia/Tetraparesis"
  ],
  "sponsor": "Paradromics",
  "url": "https://clinicaltrials.gov/study/NCT07357428"
 },
 {
  "company": "Nervonik",
  "nctId": "NCT06772142",
  "title": "Early Feasibility of the Nervonik Peripheral Nerve Stimulation Device",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "EARLY_PHASE1",
  "startDate": "2024-11-27",
  "completionDate": "2028-12-31",
  "firstPosted": "2025-01-13",
  "lastUpdated": "2026-04-13",
  "enrollment": 30,
  "conditions": [
   "Peripheral Nerve Disorder"
  ],
  "sponsor": "Nervonik",
  "url": "https://clinicaltrials.gov/study/NCT06772142"
 },
 {
  "company": "Science Corporation",
  "nctId": "NCT03333954",
  "title": "Feasibility Study of Compensation for Blindness With the PRIMA System in Patients With Dry Age Related Macular Degeneration",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2017-11-06",
  "completionDate": "2024-12-12",
  "firstPosted": "2017-11-07",
  "lastUpdated": "2026-04-02",
  "enrollment": 5,
  "conditions": [
   "Dry Age-related Macular Degeneration"
  ],
  "sponsor": "Science Corporation",
  "url": "https://clinicaltrials.gov/study/NCT03333954"
 },
 {
  "company": "Andromeda Surgical",
  "nctId": "NCT06668142",
  "title": "A Prospective, Multicenter, Open-label Study of the Beacon Platform for Holmium Laser Enucleation of the Prostate (HoLEP)",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-12-12",
  "completionDate": "2026-12-30",
  "firstPosted": "2024-10-31",
  "lastUpdated": "2026-03-23",
  "enrollment": 54,
  "conditions": [
   "Benign Prostatic Hyperplasia"
  ],
  "sponsor": "Andromeda Surgical",
  "url": "https://clinicaltrials.gov/study/NCT06668142"
 },
 {
  "company": "Activ Surgical",
  "nctId": "NCT07453797",
  "title": "A Prospective Study Assessing ActivSight Imaging for Intraoperative Perfusion Evaluation in Left-Sided Colectomy",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2026-03",
  "completionDate": "2027-02",
  "firstPosted": "2026-03-06",
  "lastUpdated": "2026-03-06",
  "enrollment": 150,
  "conditions": [
   "Colorectal Cancer"
  ],
  "sponsor": "Activ Surgical",
  "url": "https://clinicaltrials.gov/study/NCT07453797"
 },
 {
  "company": "Ossium Health",
  "nctId": "NCT05170828",
  "title": "Cryopreserved MMUD BM With PTCy for Hematologic Malignancies",
  "status": "WITHDRAWN",
  "whyStopped": "Change in Study Design",
  "phase": "PHASE1",
  "startDate": "2022-09",
  "completionDate": "2024-03",
  "firstPosted": "2021-12-28",
  "lastUpdated": "2026-02-24",
  "enrollment": 0,
  "conditions": [
   "Acute Leukemia",
   "Myelodysplastic Syndromes",
   "T-lymphoblastic Lymphoma",
   "Acute Lymphocytic Leukemia"
  ],
  "sponsor": "Ossium Health, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT05170828"
 },
 {
  "company": "Recursion Pharmaceuticals",
  "nctId": "NCT06005974",
  "title": "A Study of REC-4881 in Participants With Cancers Which Have an AXIN1 or APC Mutation",
  "status": "TERMINATED",
  "whyStopped": "Study was terminated due to sponsor decision. This decision was not related to safety concerns.",
  "phase": "PHASE2",
  "startDate": "2024-01-15",
  "completionDate": "2025-02-24",
  "firstPosted": "2023-08-23",
  "lastUpdated": "2026-02-23",
  "enrollment": 18,
  "conditions": [
   "AXIN1 Gene Mutation",
   "APC Gene Mutation",
   "Solid Tumor"
  ],
  "sponsor": "Recursion Pharmaceuticals Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06005974"
 },
 {
  "company": "Phantom Neuro",
  "nctId": "NCT07071584",
  "title": "Evaluation of a Multi-electrode Prosthesis Control System for Real-world Tasks Performance in Individuals With Upper Limb Transradial Amputation",
  "status": "WITHDRAWN",
  "whyStopped": "The study was stopped because of recruitment challenges and sponsor's decision to pivot to a new study outside the US",
  "phase": "",
  "startDate": "2025-08-15",
  "completionDate": "2026-04",
  "firstPosted": "2025-07-17",
  "lastUpdated": "2026-02-13",
  "enrollment": 0,
  "conditions": [
   "Upper Limb Amputation Below Elbow"
  ],
  "sponsor": "Phantom Neuro Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07071584"
 },
 {
  "company": "Biolinq",
  "nctId": "NCT06560177",
  "title": "Biolinq External Interferent Protocol",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-09-10",
  "completionDate": "2024-09-27",
  "firstPosted": "2024-08-19",
  "lastUpdated": "2026-02-13",
  "enrollment": 31,
  "conditions": [
   "Diabetes",
   "Diabetes Mellitus"
  ],
  "sponsor": "Biolinq Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06560177"
 },
 {
  "company": "Biolinq",
  "nctId": "NCT06229743",
  "title": "Biolinq Safety and Effectiveness Trial",
  "status": "COMPLETED",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-02-29",
  "completionDate": "2024-06-10",
  "firstPosted": "2024-01-29",
  "lastUpdated": "2026-01-30",
  "enrollment": 247,
  "conditions": [
   "Diabetes",
   "Diabetes Mellitus"
  ],
  "sponsor": "Biolinq Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06229743"
 },
 {
  "company": "Mendaera",
  "nctId": "NCT07358351",
  "title": "Feasibility of Robotic Instrument Guidance System to Perform Safe Ultrasound-Guided Percutaneous Procedures During Routine Medical Procedures.",
  "status": "ACTIVE_NOT_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-12-03",
  "completionDate": "2025-12-12",
  "firstPosted": "2026-01-22",
  "lastUpdated": "2026-01-22",
  "enrollment": 46,
  "conditions": [
   "Percutaneous Access"
  ],
  "sponsor": "Mendaera, Inc",
  "url": "https://clinicaltrials.gov/study/NCT07358351"
 },
 {
  "company": "restor3d",
  "nctId": "NCT06311331",
  "title": "Prospective Evaluation of Clinical and Radiographic Outcomes Following Total Talus Replacement (PROCLAIM)",
  "status": "ENROLLING_BY_INVITATION",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-11-06",
  "completionDate": "2031-11",
  "firstPosted": "2024-03-15",
  "lastUpdated": "2026-01-08",
  "enrollment": 50,
  "conditions": [
   "Avascular Necrosis of the Talus",
   "Talar Osteochondral Defect of Ankle",
   "Talar Dysfunction"
  ],
  "sponsor": "Restor3D",
  "url": "https://clinicaltrials.gov/study/NCT06311331"
 },
 {
  "company": "Alto Neuroscience",
  "nctId": "NCT06502964",
  "title": "Study of ALTO-101 in Patients With Schizophrenia",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2024-06-11",
  "completionDate": "2026-02",
  "firstPosted": "2024-07-16",
  "lastUpdated": "2025-12-26",
  "enrollment": 82,
  "conditions": [
   "Schizophrenia",
   "Cognitive Impairment"
  ],
  "sponsor": "Alto Neuroscience",
  "url": "https://clinicaltrials.gov/study/NCT06502964"
 },
 {
  "company": "Cognixion",
  "nctId": "NCT07209943",
  "title": "Augmented Reality BCI Longitudinal Study for Persons With ALS, Stroke, TBI and SCI Utilizing Cognixion + Apple Vision Pro",
  "status": "NOT_YET_RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-10-16",
  "completionDate": "2026-04-30",
  "firstPosted": "2025-10-07",
  "lastUpdated": "2025-10-07",
  "enrollment": 10,
  "conditions": [
   "ALS (Amyotrophic Lateral Sclerosis)",
   "TBI Traumatic Brain Injury",
   "SCI - Spinal Cord Injury",
   "Stroke"
  ],
  "sponsor": "Cognixion",
  "url": "https://clinicaltrials.gov/study/NCT07209943"
 },
 {
  "company": "ABL Bio",
  "nctId": "NCT06126666",
  "title": "A Study With ABL103 in Subjects With Advanced or Metastatic Solid Tumors",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1",
  "startDate": "2023-11-07",
  "completionDate": "2025-12-30",
  "firstPosted": "2023-11-13",
  "lastUpdated": "2025-10-01",
  "enrollment": 96,
  "conditions": [
   "Advanced Solid Tumor"
  ],
  "sponsor": "ABL Bio, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06126666"
 },
 {
  "company": "ABL Bio",
  "nctId": "NCT07158918",
  "title": "ABL103 in Combination With Pembrolizumab, With or Without Taxane in Advanced or Metastatic Solid Tumors",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2025-08-06",
  "completionDate": "2027-12-02",
  "firstPosted": "2025-09-08",
  "lastUpdated": "2025-09-08",
  "enrollment": 65,
  "conditions": [
   "Solid Tumors"
  ],
  "sponsor": "ABL Bio, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT07158918"
 },
 {
  "company": "Eikon Therapeutics",
  "nctId": "NCT06907043",
  "title": "A Study of PARP1 Selective Inhibitor, EIK1004 (IMP1707) in Participants With Advanced Solid Tumors.",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1, PHASE2",
  "startDate": "2025-04-30",
  "completionDate": "2028-12",
  "firstPosted": "2025-04-02",
  "lastUpdated": "2025-08-19",
  "enrollment": 130,
  "conditions": [
   "Advanced Solid Tumors"
  ],
  "sponsor": "Eikon Therapeutics",
  "url": "https://clinicaltrials.gov/study/NCT06907043"
 },
 {
  "company": "Neuralink",
  "nctId": "NCT07127172",
  "title": "GB-PRIME: An Early Feasibility Study of a Precise Robotically Implanted Brain-Computer Interface for the Control of External Devices",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-07-31",
  "completionDate": "2028-01",
  "firstPosted": "2025-08-17",
  "lastUpdated": "2025-08-17",
  "enrollment": 7,
  "conditions": [
   "Tetraplegia/Tetraparesis",
   "Quadriplegia",
   "Quadriplegia/Tetraplegia",
   "Cervical Spinal Cord Injury"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT07127172"
 },
 {
  "company": "LyGenesis",
  "nctId": "NCT04496479",
  "title": "Allogenic Hepatocyte Transplantation Into Periduodenal Lymph Nodes",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE2",
  "startDate": "2022-03-11",
  "completionDate": "2027-08-20",
  "firstPosted": "2020-08-03",
  "lastUpdated": "2025-08-08",
  "enrollment": 12,
  "conditions": [
   "End Stage Liver Disease"
  ],
  "sponsor": "LyGenesis, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT04496479"
 },
 {
  "company": "Freenome",
  "nctId": "NCT06122077",
  "title": "Clinical Validation of Freenome Multiomics Blood Test for Lung Cancer Screening",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2023-11-28",
  "completionDate": "2026-06-15",
  "firstPosted": "2023-11-08",
  "lastUpdated": "2025-08-05",
  "enrollment": 20000,
  "conditions": [
   "Lung Cancer Diagnosis"
  ],
  "sponsor": "Freenome Holdings Inc.",
  "url": "https://clinicaltrials.gov/study/NCT06122077"
 },
 {
  "company": "Neuralink",
  "nctId": "NCT06992596",
  "title": "UAE-PRIME: A Feasibility Study of a Precise Robotically Implanted Brain-Computer Interface for the Control of External Devices",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-05-09",
  "completionDate": "2026-11",
  "firstPosted": "2025-05-28",
  "lastUpdated": "2025-06-05",
  "enrollment": 10,
  "conditions": [
   "Tetraplegia/Tetraparesis",
   "Quadriplegia",
   "Quadriplegia/Tetraplegia",
   "Cervical Spinal Cord Injury"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT06992596"
 },
 {
  "company": "Neuralink",
  "nctId": "NCT06700304",
  "title": "CAN-PRIME: Precise Robotically Implanted Brain-Computer Interface for the Control of External Devices",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2024-11-20",
  "completionDate": "2027-11-30",
  "firstPosted": "2024-11-21",
  "lastUpdated": "2025-05-31",
  "enrollment": 6,
  "conditions": [
   "Tetraplegia/Tetraparesis",
   "Quadriplegia",
   "Quadriplegia/Tetraplegia",
   "Cervical Spinal Cord Injury"
  ],
  "sponsor": "Neuralink Corp",
  "url": "https://clinicaltrials.gov/study/NCT06700304"
 },
 {
  "company": "ABL Bio",
  "nctId": "NCT04762641",
  "title": "This is a Study to Evaluate the Safety and Tolerability of ABL503, and to Determine the Maximum Tolerated Dose (MTD) and Recommended Phase 2 Dose (RP2D) of ABL503 in Subjects with Any Progressive Locally Advanced or Metastatic Solid Tumors",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "PHASE1",
  "startDate": "2021-04-01",
  "completionDate": "2025-11-30",
  "firstPosted": "2021-02-21",
  "lastUpdated": "2025-02-06",
  "enrollment": 100,
  "conditions": [
   "Advanced Solid Tumor"
  ],
  "sponsor": "ABL Bio, Inc.",
  "url": "https://clinicaltrials.gov/study/NCT04762641"
 },
 {
  "company": "Cognixion",
  "nctId": "NCT06810219",
  "title": "Augmented Reality BCI Longitudinal Study for Persons With Late Stage ALS",
  "status": "RECRUITING",
  "whyStopped": "",
  "phase": "",
  "startDate": "2025-01-20",
  "completionDate": "2025-08-30",
  "firstPosted": "2025-02-05",
  "lastUpdated": "2025-02-05",
  "enrollment": 10,
  "conditions": [
   "ALS (Amyotrophic Lateral Sclerosis)"
  ],
  "sponsor": "Cognixion",
  "url": "https://clinicaltrials.gov/study/NCT06810219"
 }
];
