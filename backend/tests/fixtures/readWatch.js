// Made-up answers in the shape Open Library and TVmaze really return.
module.exports = {
  openLibrary: {
    numFound: 2,
    docs: [
      { key: '/works/OL1W', title: 'The Little Garden', author_name: ['Nadia Samir'], cover_i: 1234567, number_of_pages_median: 240, first_publish_year: 2019 },
      { key: '/works/OL2W', title: 'The Little Garden: Notes', author_name: ['Nadia Samir', 'Omar Fathy', 'Third'], first_publish_year: 2021 },
      { key: '/works/OL3W' },
    ],
  },
  tvmazeSearch: [
    { score: 0.9, show: { id: 9001, name: 'Harbour Lights', premiered: '2021-03-04', image: { medium: 'http://static.tvmaze.com/uploads/images/medium_portrait/1/1.jpg' }, network: { name: 'Sample TV' } } },
    { score: 0.5, show: { id: 9002, name: 'Harbour Lights: After Hours', premiered: null, image: null, webChannel: { name: 'Streamy' } } },
  ],
  tvmazeShow: {
    id: 9001, name: 'Harbour Lights', image: { medium: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/1.jpg' },
    _embedded: { episodes: [
      { season: 1, number: 1, name: 'Pilot', airdate: '2021-03-04' },
      { season: 1, number: 2, name: 'The Storm', airdate: '2021-03-11' },
      { season: 1, number: 3, name: 'Low Tide', airdate: '2021-03-18' },
      { season: 1, number: null, name: 'Christmas Special', airdate: '2021-12-25' },
      { season: 2, number: 1, name: 'Return', airdate: '2022-04-01' },
      { season: 2, number: 2, name: 'Old Friends', airdate: '' },
    ] },
  },
};
