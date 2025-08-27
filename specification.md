Project Overview -
Lead enricher is an scraper that will enrich leads recieved from apollo.io with their google and yelp rating and review count.
It will be run locally on this machine and will be using VPN(to avoid getting blocked).
Document input example - founder-test-12.csv in your Downloads folder

Project Features -

1. User would be able to upload csv file
2. app will parse the csv.
3. from the email, domain will be extracted excluding free emails like gmail.com or outlook.com
4. scraper will visit the website, scrape location data from website (this location will be used, if location couldnt be found in the website then only location data from csv will be used a fallback)
5. Address along with name, clicnic name, provider or other details can be chosen from the csv to be used in combination to find the listings with accuracy.
6. Scraper will only scrape ratings and review count from both yelp and google places listings.
7. It will be then saved in a new csv - with these new columns for ratings and reviews.

Requirement -

1. the scraper should be optimized and use all important enhancement and optimizations to not be blocked by google and yelp.
2. we will be scraping data from US listings, i will be using vpn in my system, that will tunnel all traffic with US server.

Tech stack -
Node/express for backend.
sql-lite to save job status, pause and resume
react for frontend. we dont need nextjs as this system will be a light scraper system
