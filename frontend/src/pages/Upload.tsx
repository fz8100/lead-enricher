import React from 'react';
import { useNavigate } from 'react-router-dom';
import FileUpload from '@/components/FileUpload';
import Navigation from '@/components/layout/Navigation';
import { Activity, Target, Zap } from 'lucide-react';

// ========================================
// UPLOAD PAGE COMPONENT
// ========================================
export default function Upload(): JSX.Element {
  const navigate = useNavigate();

  const handleJobCreated = (jobId: number) => {
    // Navigate to job details page
    navigate(`/jobs/${jobId}`);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      
      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          Upload Apollo.io CSV
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Upload your Apollo.io healthcare leads CSV file to start enriching them with 
          Google Places and Yelp ratings and review counts using Apify&apos;s powerful scraping platform.
        </p>
      </div>

      {/* Features grid */}
      <div className="grid md:grid-cols-3 gap-6 mb-12">
        <FeatureCard
          icon={Target}
          title="Ultra-High Accuracy"
          description="90%+ accurate matching using multi-factor verification including phone numbers, business names, and addresses."
        />
        <FeatureCard
          icon={Zap}
          title="Immediate Processing"
          description="Processing begins automatically upon upload. No manual intervention required."
        />
        <FeatureCard
          icon={Activity}
          title="Real-Time Progress"
          description="Watch your leads get enriched in real-time with live progress updates."
        />
      </div>

      {/* File upload section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8">
        <FileUpload onJobCreated={handleJobCreated} />
      </div>

      {/* Process overview */}
      <div className="mt-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-6 text-center">
          How It Works
        </h2>
        
        <div className="grid md:grid-cols-4 gap-8">
          <ProcessStep
            step={1}
            title="Upload CSV"
            description="Upload your Apollo.io export with healthcare leads"
          />
          <ProcessStep
            step={2}
            title="Parse & Validate"
            description="Extract business details and validate data quality"
          />
          <ProcessStep
            step={3}
            title="Apify Scraping"
            description="Use Apify actors to scrape Google Places and Yelp data efficiently"
          />
          <ProcessStep
            step={4}
            title="Export Results"
            description="Download enriched CSV with ratings and review counts"
          />
        </div>
      </div>
      </div>
    </div>
  );
}

// ========================================
// FEATURE CARD COMPONENT
// ========================================
interface FeatureCardProps {
  icon: React.ComponentType<{ className?: string | undefined }>;
  title: string;
  description: string;
}

function FeatureCard({ icon: Icon, title, description }: FeatureCardProps): JSX.Element {
  return (
    <div className="text-center p-6 bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="flex justify-center mb-4">
        <Icon className="h-12 w-12 text-primary-600" />
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-gray-600 text-sm">{description}</p>
    </div>
  );
}

// ========================================
// PROCESS STEP COMPONENT
// ========================================
interface ProcessStepProps {
  step: number;
  title: string;
  description: string;
}

function ProcessStep({ step, title, description }: ProcessStepProps): JSX.Element {
  return (
    <div className="text-center">
      <div className="flex justify-center mb-4">
        <div className="flex items-center justify-center w-12 h-12 bg-primary-100 text-primary-600 rounded-full text-xl font-bold">
          {step}
        </div>
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-gray-600 text-sm">{description}</p>
    </div>
  );
}