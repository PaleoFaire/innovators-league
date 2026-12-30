#!/usr/bin/env python3
"""Clinical trials run by the companies in the database, from ClinicalTrials.gov (free, no key).

Every company in biotech, and any other whose description says it treats patients, is looked up as a trial's
sponsor. A trial counts only when the lead sponsor's own name is the company's: the register's search is loose.
Open trials are kept, and those that ended in the last year.

Until 29 Dec 2026 the names were typed in here, and most were firms we don't cover (Vertex, BioNTech, Illumina).

Writes data/clinical_trials_active.json and data/clinical_trials_auto.js. If the register does not answer, the
last good files stay.
"""

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import requests

from fetch_lobbying import same_name
from sec_companies import ROOT, medical

API = "https://clinicaltrials.gov/api/v2/studies"
HEADERS = {"User-Agent": "research-script/1.0"}
FIELDS = ("NCTId,BriefTitle,OverallStatus,WhyStopped,Phase,StartDate,PrimaryCompletionDate,LastUpdatePostDate,"
          "StudyFirstPostDate,EnrollmentCount,LeadSponsorName,Condition")
OPEN = {"RECRUITING", "NOT_YET_RECRUITING", "ACTIVE_NOT_RECRUITING", "ENROLLING_BY_INVITATION"}


def row(company, study):
    p = study["protocolSection"]
    status, design = p.get("statusModule", {}), p.get("designModule", {})
    date = lambda key: status.get(key, {}).get("date", "")
    number = p["identificationModule"]["nctId"]
    return {"company": company, "nctId": number, "title": p["identificationModule"].get("briefTitle", ""),
            "status": status.get("overallStatus", ""), "whyStopped": status.get("whyStopped", ""),
            "phase": ", ".join(x for x in design.get("phases", []) if x != "NA"), "startDate": date("startDateStruct"),
            "completionDate": date("primaryCompletionDateStruct"), "firstPosted": date("studyFirstPostDateStruct"),
            "lastUpdated": date("lastUpdatePostDateStruct"), "enrollment": design.get("enrollmentInfo", {}).get("count", 0),
            "conditions": p.get("conditionsModule", {}).get("conditions", [])[:4],
            "sponsor": p.get("sponsorCollaboratorsModule", {}).get("leadSponsor", {}).get("name", ""),
            "url": f"https://clinicaltrials.gov/study/{number}"}


def trials(company):
    for wait in (3, 10, None):
        try:
            answer = requests.get(API, headers=HEADERS, timeout=40, params={
                "query.lead": f'"{company}"', "sort": "LastUpdatePostDate:desc", "pageSize": 100, "fields": FIELDS})
            answer.raise_for_status()
            return [row(company, s) for s in answer.json().get("studies", [])]
        except requests.RequestException as e:
            if wait is None:
                print(f"  {company}: {e}")
                return None
            time.sleep(wait)


def worth_keeping(trial, today):
    if trial["status"] in OPEN:
        return True
    return trial["lastUpdated"] >= (today - timedelta(days=365)).strftime("%Y-%m-%d")


def main():
    today, companies = datetime.now(), medical()
    with ThreadPoolExecutor(4) as pool:
        answers = list(pool.map(trials, companies))
    if answers.count(None) > len(companies) / 10:
        sys.exit("ClinicalTrials.gov did not answer for more than one company in ten, so the last good files stay")
    rows, seen = [], set()
    for company, found in zip(companies, answers):
        for t in found or []:
            if t["nctId"] not in seen and same_name(company, t["sponsor"]) and worth_keeping(t, today):
                seen.add(t["nctId"])
                rows.append(t)
    rows.sort(key=lambda t: t["lastUpdated"], reverse=True)
    text = json.dumps(rows, ensure_ascii=False, indent=1)
    (ROOT / "data" / "clinical_trials_active.json").write_text(text + "\n", encoding="utf-8")
    (ROOT / "data" / "clinical_trials_auto.js").write_text(
        f"// ClinicalTrials.gov, read {today:%Y-%m-%d}. Written by scripts/fetch_clinical_trials.py\nconst CLINICAL_TRIALS = {text};\n", encoding="utf-8")
    print(f"{len(rows)} trials at {len({t['company'] for t in rows})} of {len(companies)} companies")


if __name__ == "__main__":
    main()
