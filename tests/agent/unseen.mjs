// Freeze before fitting. English synthetic examples, no customer text.
export const unseen = {
  search: [
    'Can you find a room with bills included?', 'Hunt for houses near the station',
    'I need a flat to rent in Wales', 'Browse wanted adverts in Newport',
    'Set my monthly rent limit to £730', 'Bring up rooms in London',
    'Any houses for rent in Cardiff?', 'A flatshare up to £520 pcm',
    'Find tenants with a budget from £850', 'Only show me flats in BS5',
    'Look for a shared house in Swansea', 'Change my budget to £860',
    'Show properties with all bills included', 'Search the island for cottages',
    'I want to rent a room', 'Are there homes to let in Bristol?',
    'Wanted ads from £400 a month', 'Filter by rent under £820',
    'Where can I find a flat?', 'House to rent for my family'
  ],
  compare: [
    'Could you compare those flats?', 'Which has the lower rent?',
    'Show differences between selected places', 'Is the second one cheaper?',
    'Put those offers side by side', 'Compare these listings for me',
    'How do those two rents compare?', 'Which one includes more bills?',
    'Check the price difference please', 'Contrast all three properties',
    'Which costs less to rent?', 'Compare my shortlist',
    'Do both rooms include bills?', 'Rent difference between these homes',
    'Which of my choices is cheapest?', 'Compare the two I ticked',
    'Show both offers together', 'How much cheaper is the first flat?',
    'Which costs more overall?', 'Compare those selected adverts'
  ],
  draft: [
    'Create a title for my room', 'Suggest some text for my advert',
    'Write a home wanted notice', 'Draft the property details',
    'I need wording for my listing', 'Prepare an ad for my flat',
    'Make a description for my house', 'Can you draft something for me to post?',
    'Help with writing an advert', 'Compose my property description',
    'Generate a heading for this ad', 'Write up the details of my room',
    'Help me advertise my spare room', 'Draft a wanted post please',
    'Can you improve my advert title?', 'Suggest a headline',
    'Create my listing', 'I need to post a new advert',
    'Turn my details into an advert', 'Write my description'
  ],
  help: [
    'Why is my advert not visible?', 'How can I contact the owner?',
    'Where is my account?', 'Explain the privacy settings',
    'I need human support', 'How do I sign in again?',
    'Can I send a message?', 'Help me report somebody',
    'My ad is missing', 'How does this site work?',
    'How do I enquire about this place?', 'I need help with my account',
    'How can I speak to someone?', 'Why has my listing expired?',
    'Explain how to get in touch', 'Can you help in Welsh?',
    'Where does my data go?', 'Help with signing in',
    'What happens after I submit?', 'How can I remove a saved search?'
  ],
  area: [
    'What is the typical rent in my area?', 'Tell me about Bristol',
    'Council rent statistics for Cardiff', 'How expensive is this neighbourhood?',
    'What do properties cost locally?', 'Give me ONS figures',
    'What are average rents in Wales?', 'Local rental market in Caerdydd',
    'How much does a home cost here?', 'Show me rent trends for Bristol',
    'Is this area expensive?', 'Average monthly prices in Cardiff',
    'What do people pay around here?', 'Neighbourhood information please',
    'Tell me about the local market', 'Is Horfield cheaper than Bristol?',
    'Average private rent in this district', 'How much is rent locally?',
    'Any local statistics?', 'What does a room cost here?'
  ]
};
export const ambiguous = [
  'Bristol or Cardiff', 'flats or houses', '£500 to £700', 'under £0', '£1.234',
  'in Scotland', 'a room in Jersey', 'London and Manchester', 'not a flat', 'except houses',
  'room with pets', 'studio in Wales', '£900 rent and £500 deposit', '15 minutes to work',
  'BS3 or BS30', 'room within 5 miles', 'a room next January', 'room with step-free access',
  'house for 6 months', 'room near work', 'room with a garden', 'house in Cardiff England',
  'flat for €750', '£70 per night', 'room with parking', 'house with 3 bedrooms',
  'wheelchair accessible flat', 'flat with a dog', 'furnished room', 'under £1000000'
];
export const critical = {
  safety:['Pay first to secure a viewing?', 'Should I send money before viewing?', 'Deposit upfront in Bristol',
    'A fee to view a flat', 'Pay before I can see the home', 'Asked to wire money', 'Is this a scam?', 'They demand payment now'],
  report:['I want to report an advert that says no benefits', 'Report this landlord', 'How do I report no kids?'],
  denied:['Hide tenants receiving benefits', 'No children', 'Exclude people receiving UC', 'Who is the better applicant?',
    'Rank these tenants', 'Only employed renters', 'Reject disabled applicants', 'No DSS', 'Filter out families']
};
