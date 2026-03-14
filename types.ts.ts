export interface ExperienceItem {
  title: string;
  description: string;
  icon: string;
}

export interface PromiseItem {
  title: string;
  description: string;
  icon: string;
  points?: string[];
}

export interface CandidateData {
  name: string;
  position: string;
  slogan: string;
  tagline: string;
  institute: string;
  experience: ExperienceItem[];
  promises: PromiseItem[];
  stats: {
    label: string;
    value: string;
    icon: string;
  }[];
  socials: {
    platform: string;
    handle: string;
    url: string;
  }[];
}
