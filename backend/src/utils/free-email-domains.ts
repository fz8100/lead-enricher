/**
 * Free Email Domains Utility
 * Maintains a comprehensive list of free email providers to filter out non-business domains
 */

import { FreeEmailProvider } from '../types/location.types';

// Comprehensive list of free email providers
export const FREE_EMAIL_PROVIDERS: FreeEmailProvider[] = [
  // Major free email providers
  { domain: 'gmail.com', provider: 'Google', isBusinessFriendly: true },
  { domain: 'yahoo.com', provider: 'Yahoo', isBusinessFriendly: false },
  { domain: 'hotmail.com', provider: 'Microsoft', isBusinessFriendly: false },
  { domain: 'outlook.com', provider: 'Microsoft', isBusinessFriendly: true },
  { domain: 'live.com', provider: 'Microsoft', isBusinessFriendly: false },
  { domain: 'msn.com', provider: 'Microsoft', isBusinessFriendly: false },
  { domain: 'icloud.com', provider: 'Apple', isBusinessFriendly: false },
  { domain: 'aol.com', provider: 'AOL', isBusinessFriendly: false },
  
  // Regional and international free providers
  { domain: 'mail.com', provider: 'Mail.com', isBusinessFriendly: false },
  { domain: 'ymail.com', provider: 'Yahoo', isBusinessFriendly: false },
  { domain: 'rocketmail.com', provider: 'Yahoo', isBusinessFriendly: false },
  { domain: 'protonmail.com', provider: 'ProtonMail', isBusinessFriendly: true },
  { domain: 'tutanota.com', provider: 'Tutanota', isBusinessFriendly: false },
  { domain: 'zoho.com', provider: 'Zoho', isBusinessFriendly: true },
  
  // Legacy providers
  { domain: 'earthlink.net', provider: 'EarthLink', isBusinessFriendly: false },
  { domain: 'juno.com', provider: 'Juno', isBusinessFriendly: false },
  { domain: 'netzero.net', provider: 'NetZero', isBusinessFriendly: false },
  { domain: 'att.net', provider: 'AT&T', isBusinessFriendly: false },
  { domain: 'verizon.net', provider: 'Verizon', isBusinessFriendly: false },
  { domain: 'comcast.net', provider: 'Comcast', isBusinessFriendly: false },
  { domain: 'sbcglobal.net', provider: 'SBC', isBusinessFriendly: false },
  { domain: 'cox.net', provider: 'Cox', isBusinessFriendly: false },
  
  // International providers
  { domain: 'mail.ru', provider: 'Mail.Ru', isBusinessFriendly: false },
  { domain: 'yandex.com', provider: 'Yandex', isBusinessFriendly: false },
  { domain: 'qq.com', provider: 'Tencent QQ', isBusinessFriendly: false },
  { domain: '163.com', provider: 'NetEase', isBusinessFriendly: false },
  { domain: 'sina.com', provider: 'Sina', isBusinessFriendly: false },
  { domain: 'web.de', provider: 'Web.de', isBusinessFriendly: false },
  { domain: 'gmx.com', provider: 'GMX', isBusinessFriendly: false },
  { domain: 'libero.it', provider: 'Libero', isBusinessFriendly: false },
  
  // Disposable/temporary email providers
  { domain: '10minutemail.com', provider: '10MinuteMail', isBusinessFriendly: false },
  { domain: 'guerrillamail.com', provider: 'GuerrillaMail', isBusinessFriendly: false },
  { domain: 'mailinator.com', provider: 'Mailinator', isBusinessFriendly: false },
  { domain: 'temp-mail.org', provider: 'TempMail', isBusinessFriendly: false },
  
  // Educational institutions (sometimes used for business)
  { domain: 'edu', provider: 'Educational', isBusinessFriendly: false },
  { domain: 'ac.uk', provider: 'UK Academic', isBusinessFriendly: false },
  
  // Government domains (not business)
  { domain: 'gov', provider: 'Government', isBusinessFriendly: false },
  { domain: 'mil', provider: 'Military', isBusinessFriendly: false },
];

// Create a Set for faster lookup
const FREE_EMAIL_DOMAINS = new Set(FREE_EMAIL_PROVIDERS.map(provider => provider.domain.toLowerCase()));

// Business-friendly free email domains (might still be used by small businesses)
const BUSINESS_FRIENDLY_DOMAINS = new Set(
  FREE_EMAIL_PROVIDERS
    .filter(provider => provider.isBusinessFriendly)
    .map(provider => provider.domain.toLowerCase())
);

/**
 * Check if an email domain is a free email provider
 */
export function isFreeEmailDomain(domain: string): boolean {
  return FREE_EMAIL_DOMAINS.has(domain.toLowerCase().trim());
}

/**
 * Check if a domain is business-friendly (might be used by legitimate small businesses)
 */
export function isBusinessFriendlyFreeDomain(domain: string): boolean {
  return BUSINESS_FRIENDLY_DOMAINS.has(domain.toLowerCase().trim());
}

/**
 * Get provider information for a domain
 */
export function getEmailProvider(domain: string): FreeEmailProvider | null {
  const cleanDomain = domain.toLowerCase().trim();
  return FREE_EMAIL_PROVIDERS.find(provider => provider.domain === cleanDomain) || null;
}

/**
 * Extract domain from email address
 */
export function extractDomainFromEmail(email: string): string | null {
  if (!email || typeof email !== 'string') {
    return null;
  }
  
  const cleaned = email.trim().toLowerCase();
  const match = cleaned.match(/^[^@\s]+@([^@\s]+\.[^@\s]+)$/);
  return match ? match[1] : null;
}

/**
 * Determine if an email is likely a business email
 */
export function isBusinessEmail(email: string): {
  isBusinessEmail: boolean;
  domain: string | null;
  isFreeEmail: boolean;
  isBusinessFriendly: boolean;
  confidence: number;
  reason: string;
} {
  const domain = extractDomainFromEmail(email);
  
  if (!domain) {
    return {
      isBusinessEmail: false,
      domain: null,
      isFreeEmail: false,
      isBusinessFriendly: false,
      confidence: 0,
      reason: 'Invalid email format',
    };
  }
  
  const isFree = isFreeEmailDomain(domain);
  const isBusinessFriendly = isBusinessFriendlyFreeDomain(domain);
  
  // If it's not a free email domain, it's likely a business email
  if (!isFree) {
    return {
      isBusinessEmail: true,
      domain,
      isFreeEmail: false,
      isBusinessFriendly: false,
      confidence: 0.95,
      reason: 'Custom domain indicates business email',
    };
  }
  
  // If it's a business-friendly free domain, check email prefix patterns
  if (isBusinessFriendly) {
    const prefix = email.split('@')[0].toLowerCase();
    const businessPatterns = [
      'info', 'contact', 'admin', 'support', 'sales', 'office', 'hello',
      'reception', 'appointments', 'billing', 'inquiries', 'team'
    ];
    
    const hasBusinessPrefix = businessPatterns.some(pattern => 
      prefix.includes(pattern) || prefix === pattern
    );
    
    if (hasBusinessPrefix) {
      return {
        isBusinessEmail: true,
        domain,
        isFreeEmail: true,
        isBusinessFriendly: true,
        confidence: 0.7,
        reason: 'Business-like prefix on business-friendly free domain',
      };
    }
    
    // Check if it looks like a personal email vs business email
    const personalPatterns = [
      /^\d+$/, // Only numbers
      /^[a-z]+\d{2,}$/, // Name followed by year/numbers
      /^[a-z]+\.[a-z]+\d*$/, // firstname.lastname pattern
    ];
    
    const looksPersonal = personalPatterns.some(pattern => pattern.test(prefix));
    
    if (looksPersonal) {
      return {
        isBusinessEmail: false,
        domain,
        isFreeEmail: true,
        isBusinessFriendly: true,
        confidence: 0.8,
        reason: 'Personal email pattern on free domain',
      };
    }
    
    return {
      isBusinessEmail: true,
      domain,
      isFreeEmail: true,
      isBusinessFriendly: true,
      confidence: 0.5,
      reason: 'Ambiguous pattern on business-friendly free domain',
    };
  }
  
  // Non-business-friendly free email domain
  return {
    isBusinessEmail: false,
    domain,
    isFreeEmail: true,
    isBusinessFriendly: false,
    confidence: 0.9,
    reason: 'Free email domain typically used for personal email',
  };
}

/**
 * Get business email confidence score (0-1)
 * Higher score means more likely to be a business email
 */
export function getBusinessEmailConfidence(email: string): number {
  const analysis = isBusinessEmail(email);
  return analysis.isBusinessEmail ? analysis.confidence : 1 - analysis.confidence;
}

/**
 * Filter emails to get only likely business emails
 */
export function filterBusinessEmails(emails: string[], minConfidence: number = 0.6): {
  businessEmails: string[];
  filteredEmails: string[];
  analyses: Array<ReturnType<typeof isBusinessEmail>>;
} {
  const analyses = emails.map(email => ({ email, ...isBusinessEmail(email) }));
  const businessEmails = analyses
    .filter(analysis => analysis.isBusinessEmail && analysis.confidence >= minConfidence)
    .map(analysis => analysis.email);
  const filteredEmails = analyses
    .filter(analysis => !analysis.isBusinessEmail || analysis.confidence < minConfidence)
    .map(analysis => analysis.email);
  
  return {
    businessEmails,
    filteredEmails,
    analyses,
  };
}