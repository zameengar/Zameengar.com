export const PROPERTY_TYPES = ['House', 'Apartment', 'Plot', 'Commercial', 'Farmhouse'];
export const AREA_UNITS = ['Marla', 'Kanal', 'Sq. Ft.', 'Sq. Yd.'];
export const RESIDENTIAL_TYPES = ['House', 'Apartment', 'Farmhouse'];
export const MAX_IMAGES = 10;
export const MAX_IMAGE_MB = 15; // before compression
export const DEFAULT_LISTING_LIMIT = 5;

export const FEATURE_GROUPS: Record<string, string[]> = {
    Utilities: ['Electricity', 'Sui Gas', 'Water Supply', 'Sewerage', 'Broadband Internet', 'Backup Generator', 'Solar Panels'],
    'Comfort & Rooms': ['Central Air Conditioning', 'Central Heating', 'Lawn / Garden', 'Servant Quarter', 'Drawing Room', 'Study Room', 'Store Room', 'Swimming Pool', 'Lift / Elevator'],
    'Plot & Security': ['Corner', 'Park Facing', 'Boundary Wall', 'Security Staff', 'CCTV Cameras', 'Maintenance Staff', 'Gated Community'],
    Nearby: ['Nearby Schools', 'Nearby Hospital', 'Nearby Mosque', 'Nearby Market', 'Nearby Public Transport'],
};

export const REPORT_REASONS = ['Spam', 'Fake / Scam', 'Inappropriate Content', 'Property already sold', 'Wrong price or details', 'Other'];

export const SORT_OPTIONS = [
    { value: 'newest', label: 'Newest first' },
    { value: 'trending', label: 'Trending' },
    { value: 'popular', label: 'Most popular' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'price-asc', label: 'Price: low to high' },
    { value: 'price-desc', label: 'Price: high to low' },
    { value: 'area-desc', label: 'Area: largest first' },
];
