# The ROS Innovators League

A database of the companies building hard tech: defense, space, energy, nuclear, robotics, chips, biotech and more. Built by the [Rational Optimist Society](https://www.rationaloptimistsociety.com).

- **Site**: https://paleofaire.github.io/innovators-league/
- **The records**: `data.js`. Every company, with the rounds, investors and events tied to it. Pages read it directly; there is no build step.

## What runs, and when

| Job | What it reads | When |
|---|---|---|
| [Daily data sync](.github/workflows/daily-data-sync.yml) | Funding rounds, SEC filings (8-K, Form 4, Form D, S-1), federal contracts and research awards, new federal rules, launches, news | Every day |
| [Jobs and stocks](.github/workflows/jobs-stocks-sync.yml) | Every company's own job board, share prices | Once a day, after the New York close |
| [First-party watcher](.github/workflows/first-party-watcher.yml) | The companies' own newsrooms | Every day |
| [Fund pages](.github/workflows/vc-portfolio-watcher.yml) | The portfolio pages of the funds we follow | Mondays |
| [Weekly records](.github/workflows/weekly-records.yml) | Federal grants, clinical trials, FDA decisions, DARPA contracts; the lobbying register once a month | Mondays |
| [Build-Out Pulse](.github/workflows/pulse-weekly.yml) | Hiring by state and role | Weekly |

The daily job ends with [`scripts/check_fresh.py`](scripts/check_fresh.py). It lists every data file the pages load, the day each last changed, and turns the run red when one has gone quiet.

## Rules for the data

- A number carries a link to the record it came from wherever one exists. Numbers nobody can trace don't go in.
- A filing, award or price belongs to a company only when the name on it is that company's own. Near matches are turned away.
- When a source fails, the last good file stays and the freshness check says so.
- [`scripts/validate_data_quality.py`](scripts/validate_data_quality.py) runs before every automatic commit and stops it if a record breaks these rules.

## Tests

```bash
for t in scripts/tests/test_*.py; do python3 "$t"; done; for t in scripts/tests/test_*.js; do node "$t"; done
```
