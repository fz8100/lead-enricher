# Lead Enricher Actor

High-performance Apify actor for lead enrichment and business listing scraping from Google Places and Yelp. Processes Apollo CSV data and enriches with ratings, reviews, and business information.

## Input

The actor expects an input with the following structure:

```json
{
  "leads": [
    {
      "organization_name": "Company Name",
      "name": "Contact Name", 
      "city": "City Name",
      "organization_state": "State",
      "phone": "Phone Number",
      "website": "Website URL"
    }
  ]
}
```

## Output

Returns enriched lead data with additional business information from Google Places and Yelp.