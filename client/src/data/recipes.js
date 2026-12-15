// Placeholder data until the API and database is ready
// Just waiting for Ned to get the API ready:
// tags are used by the filter chips on the home page;
// serves is shown in the little boxes on the recipe page;
// likes is the starting count from other cooks, shown with the heart on the cards:
const recipes = [
  {
    id: 1, title: 'Basil Pesto Pasta', time: 20, serves: 2, difficulty: 'Easy', likes: 128, author: 'Amira', tags: ['Vegetarian'],
    ingredients: ['200g spaghetti', '1 bunch of basil', '2 tbsp pine nuts', '50g parmesan', '1 garlic clove', 'Olive oil'],
    steps: ['Cook the pasta in salted water.', 'Blend the basil, pine nuts, parmesan, garlic and oil.', 'Mix the pesto through the pasta and serve.'],
  },
  {
    id: 2, title: 'Saffron Risotto', time: 40, serves: 4, difficulty: 'Medium', likes: 94, author: 'Tom', tags: ['Vegetarian'],
    ingredients: ['300g risotto rice', '1 onion', 'Pinch of saffron', '1L vegetable stock', '50g butter', '50g parmesan'],
    steps: ['Soften the onion in butter.', 'Stir in the rice and saffron.', 'Add the stock a ladle at a time until the rice is cooked.', 'Stir in the parmesan.'],
  },
  {
    id: 3, title: 'Southampton Fish Pie', time: 60, serves: 4, difficulty: 'Medium', likes: 71, author: 'Jess', tags: [],
    ingredients: ['400g mixed fish', '800g potatoes', '500ml milk', '50g butter', '2 tbsp flour', 'Handful of peas'],
    steps: ['Boil and mash the potatoes.', 'Make a white sauce with the butter, flour and milk.', 'Add the fish and peas to the sauce in a dish.', 'Top with mash and bake for 30 minutes.'],
  },
  {
    id: 4, title: 'Chickpea Curry', time: 35, serves: 4, difficulty: 'Easy', likes: 203, author: 'Ravi', tags: ['Vegetarian', 'Curries'],
    ingredients: ['2 tins of chickpeas', '1 tin of chopped tomatoes', '1 onion', '2 tbsp curry paste', '200ml coconut milk', 'Fresh coriander'],
    steps: ['Fry the onion until soft.', 'Add the curry paste and cook for a minute.', 'Add the tomatoes, chickpeas and coconut milk and simmer for 20 minutes.', 'Top with coriander.'],
  },
  {
    id: 5, title: 'Lemon Drizzle Cake', time: 50, serves: 8, difficulty: 'Easy', likes: 112, author: 'Ellie', tags: ['Vegetarian', 'Baking'],
    ingredients: ['225g butter', '225g caster sugar', '4 eggs', '225g self-raising flour', '2 lemons', '85g icing sugar'],
    steps: ['Beat the butter and sugar together.', 'Add the eggs, flour and lemon zest.', 'Bake at 180C for 40 minutes.', 'Mix lemon juice with icing sugar and pour over the warm cake.'],
  },
  {
    id: 6, title: 'Lamb Tagine', time: 120, serves: 4, difficulty: 'Hard', likes: 56, author: 'Omar', tags: [],
    ingredients: ['500g diced lamb', '1 onion', '2 tsp ras el hanout', '1 tin of chopped tomatoes', '100g dried apricots', '400ml stock'],
    steps: ['Brown the lamb in batches.', 'Soften the onion with the spices.', 'Add the lamb, tomatoes, apricots and stock.', 'Cover and cook slowly for 1.5 hours.'],
  },
]

export default recipes
