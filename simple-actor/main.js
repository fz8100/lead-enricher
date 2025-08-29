const { Actor } = require('apify');

Actor.main(async () => {
    console.log('🚀 Lead Enricher Actor Started');
    
    // Get input
    const input = await Actor.getInput();
    console.log('Input received:', JSON.stringify(input, null, 2));
    
    if (!input || !input.leads || !Array.isArray(input.leads)) {
        throw new Error('Input must contain a leads array');
    }
    
    console.log(`Processing ${input.leads.length} leads`);
    
    // Process each lead with mock enrichment
    for (const [index, lead] of input.leads.entries()) {
        const enrichedLead = {
            originalLead: lead,
            success: true,
            confidence: Math.random() * 0.3 + 0.7, // 0.7 to 1.0
            mockEnrichment: {
                rating: Math.round((Math.random() * 2 + 3) * 10) / 10,
                reviews: Math.floor(Math.random() * 100) + 10,
                website: lead.website || `https://mock-${Date.now()}.com`,
                dataQuality: 'high'
            },
            processedAt: new Date().toISOString()
        };
        
        // Push to dataset
        await Actor.pushData(enrichedLead);
        
        console.log(`✅ Processed lead ${index + 1}/${input.leads.length}: ${lead.organization_name}`);
    }
    
    console.log('🏁 Lead enrichment completed successfully');
});