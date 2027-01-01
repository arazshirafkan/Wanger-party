export const partyEn = {
  // category | difficulty | prompt
  act: `
actions|1|Brushing your teeth
actions|1|Riding a bicycle
actions|1|Flying a kite
actions|1|Blowing up a balloon
actions|1|Walking a very strong dog
actions|2|Changing a light bulb
actions|2|Building a sandcastle
actions|2|Trying on shoes that are too small
actions|2|Carrying a wobbly cake
actions|2|Parallel parking
actions|3|Assembling furniture with missing parts
actions|3|Pretending to enjoy a gift
actions|3|Waiting for a slow web page
animals|1|Elephant
animals|1|Monkey
animals|1|Penguin
animals|1|Snake
animals|1|Rabbit
animals|2|Kangaroo
animals|2|Crab
animals|2|Giraffe
animals|2|Woodpecker
animals|3|Sloth
animals|3|Chameleon
animals|3|Hedgehog
jobs|1|Doctor
jobs|1|Firefighter
jobs|1|Chef
jobs|1|Painter
jobs|2|Hairdresser
jobs|2|Photographer
jobs|2|Orchestra conductor
jobs|2|Dentist
jobs|3|Lighthouse keeper
jobs|3|Sound engineer
jobs|3|Referee
objects|1|Umbrella
objects|1|Scissors
objects|1|Telephone
objects|2|Washing machine
objects|2|Vacuum cleaner
objects|2|Elevator
objects|2|Sewing machine
objects|3|Revolving door
objects|3|Escalator
objects|3|Alarm clock
emotions|1|Happy
emotions|1|Sleepy
emotions|1|Scared
emotions|2|Jealous
emotions|2|Proud
emotions|2|Bored
emotions|3|Nostalgic
emotions|3|Suspicious
stories|1|Little Red Riding Hood
stories|1|Cinderella
stories|1|The Three Little Pigs
stories|2|Jack and the Beanstalk
stories|2|Pinocchio
stories|2|Robin Hood
stories|2|Sleeping Beauty
stories|3|Around the World in Eighty Days
stories|3|Treasure Island
stories|3|The Emperor's New Clothes
actions|1|Eating ice cream on a hot day
actions|1|Tying your shoelaces
actions|1|Skipping rope
actions|1|Fishing
actions|1|A sneeze that will not come
actions|2|Walking on ice
actions|2|Chopping onions
actions|2|Losing your keys
actions|2|Running for the bus
actions|2|Washing a window
actions|2|Waking up to an alarm
actions|2|Blowing out birthday candles
actions|3|Taking a group photo
actions|3|Looking for a parking space
actions|3|Catching a fly by hand
actions|3|Haggling at a market
animals|1|Cat
animals|1|Chicken
animals|1|Frog
animals|2|Peacock
animals|2|Gorilla
animals|2|Spider
animals|2|Ostrich
animals|3|Octopus
animals|3|Snail
jobs|1|Driver
jobs|1|Teacher
jobs|2|Tailor
jobs|2|Delivery courier
jobs|2|Magician
jobs|3|Tightrope walker
jobs|3|Detective
jobs|3|News presenter
objects|1|Glasses
objects|1|Ball
objects|2|Old television
objects|2|Coffee machine
objects|3|A lost remote control
objects|3|A pen that will not write
emotions|2|Shy
emotions|2|Excited
emotions|3|Confused
emotions|3|Relieved
stories|1|Aladdin
stories|2|Puss in Boots
stories|2|Hansel and Gretel
stories|3|Alice in Wonderland
stories|3|Romeo and Juliet`,
  // category | answer ; accepted alternatives
  secret: `
animal|Giraffe
animal|Octopus
animal|Penguin
animal|Bee;Honeybee
animal|Camel
animal|Dolphin
animal|Turtle;Tortoise
animal|Owl
animal|Hedgehog
animal|Shark
animal|Butterfly
animal|Parrot
object|Umbrella
object|Toothbrush
object|Mirror
object|Ladder
object|Candle
object|Pillow
object|Bicycle;Bike
object|Kettle
object|Backpack;Rucksack
object|Key
object|Clock;Watch
object|Scissors
food|Pizza
food|Watermelon
food|Honey
food|Popcorn
food|Pancake;Pancakes
food|Cheese
food|Soup
food|Pineapple
food|Chocolate
food|Rice
place|Library
place|Airport
place|Beach
place|Hospital
place|Zoo
place|Cinema;Movie theater
place|Desert
place|Supermarket
place|Volcano
place|Museum
animal|Elephant
animal|Lion
animal|Bear
animal|Cat
animal|Ant
animal|Spider
animal|Crocodile;Alligator
animal|Horse
animal|Bat
animal|Ostrich
animal|Snake
animal|Peacock
object|Glasses;Spectacles
object|Camera
object|Fridge;Refrigerator
object|Blanket
object|Book
object|Spoon
object|Carpet;Rug
object|Telephone;Phone
object|Needle
object|Ball
object|Fan
object|Suitcase
food|Apple
food|Banana
food|Ice cream
food|Yoghurt;Yogurt
food|Egg
food|Walnut
food|Lemon
food|Chips;Fries;French fries
place|School
place|Petrol station;Gas station
place|Stadium
place|Restaurant
place|Bridge
place|Cave
place|South Pole;Antarctica
place|Amusement park;Theme park
place|Underground;Subway;Metro
place|The Moon;Moon`,
  // category | name ; alternatives | clue | clue | clue
  character: `
history|Cleopatra|I ruled by the Nile.|I was the last queen of an ancient dynasty.|My name begins with C.
history|Julius Caesar;Caesar|I led an army and a republic.|A month is named after me.|Beware the Ides of March.
history|Cyrus the Great;Cyrus|I founded a great empire.|I am remembered for a clay cylinder.|My empire began in Persia.
history|Joan of Arc|I led soldiers while still a teenager.|I am a national hero of France.|My story ends in Rouen.
history|Genghis Khan|I united many tribes.|My empire grew on horseback.|I came from the steppe of Mongolia.
history|Nelson Mandela;Mandela|I spent 27 years in prison.|I became a president.|I helped end apartheid.
history|Mahatma Gandhi;Gandhi|I believed in peaceful protest.|I led a famous walk to the sea for salt.|I helped my country become independent.
history|Amelia Earhart|I loved the sky.|I crossed the Atlantic alone.|My last flight is still a mystery.
science|Albert Einstein;Einstein|I had famous hair.|I thought a lot about light and time.|E equals m c squared.
science|Marie Curie;Curie|I won two Nobel Prizes.|I studied things that glow.|I discovered radium.
science|Isaac Newton;Newton|I studied light and motion.|I described gravity.|People connect me with a falling apple.
science|Charles Darwin;Darwin|I sailed on a ship called the Beagle.|I studied finches.|I wrote about natural selection.
science|Galileo Galilei;Galileo|I improved the telescope.|I saw moons around Jupiter.|I was Italian.
science|Avicenna;Ibn Sina|I was a doctor and a philosopher.|My medical book was used for centuries.|I wrote The Canon of Medicine.
science|Ada Lovelace|I loved mathematics.|My father was a poet.|I am called the first programmer.
science|Nikola Tesla;Tesla|I worked with electricity.|I championed alternating current.|A unit of magnetism has my name.
arts|Leonardo da Vinci;Da Vinci;Leonardo|I painted and invented.|I drew flying machines.|I painted the Mona Lisa.
arts|Vincent van Gogh;Van Gogh|I painted with thick swirls.|I loved sunflowers.|I painted The Starry Night.
arts|William Shakespeare;Shakespeare|I wrote for the stage.|My theatre was the Globe.|To be, or not to be.
arts|Ludwig van Beethoven;Beethoven|I wrote nine symphonies.|I kept composing after losing my hearing.|I wrote Ode to Joy.
arts|Wolfgang Amadeus Mozart;Mozart|I toured Europe as a child.|I wrote The Magic Flute.|I was born in Salzburg.
arts|Frida Kahlo|I painted many self-portraits.|I wore flowers in my hair.|I was from Mexico.
arts|Rumi|I was a poet.|My followers whirl.|I wrote the Masnavi.
arts|Michelangelo|I worked in marble and paint.|I painted a famous ceiling.|I carved David.
fiction|Sherlock Holmes;Sherlock|I notice everything.|My friend is a doctor.|I live at 221B Baker Street.
fiction|Robin Hood|I live in a forest.|I am good with a bow.|I take from the rich and give to the poor.
fiction|Cinderella|I do a lot of housework.|I have to be home by midnight.|I lost a shoe.
fiction|Pinocchio|I am made of wood.|I want to be a real boy.|My nose gives me away.
fiction|Alice;Alice in Wonderland|I followed a rabbit.|I went to a very odd tea party.|I visited Wonderland.
fiction|Peter Pan|I never grow up.|I can fly.|I live in Neverland.
fiction|Dracula;Count Dracula|I sleep during the day.|I live in a castle.|I do not like garlic.
fiction|Robinson Crusoe|I was shipwrecked.|I lived on an island.|I met Friday.
fiction|Captain Nemo|I live under the sea.|I command a submarine.|My ship is the Nautilus.
fiction|Aladdin|I found something in a cave.|I have a magic lamp.|I get three wishes.
animals|Lion|I have a mane.|I live in a pride.|People call me king.
animals|Kangaroo|I hop.|I carry my baby in a pouch.|I live in Australia.
animals|Elephant|I have a great memory, they say.|I have big ears.|I have a trunk.
animals|Dolphin|I breathe air but live in water.|I am very clever.|I click and whistle.
animals|Frog|I start life with a tail.|I catch insects with my tongue.|I croak.
animals|Camel|I can go a long time without water.|I live in the desert.|I have a hump.
jobs|Astronaut|I train for years.|I float at work.|I travel to space.
jobs|Chef;Cook|I work with fire and knives.|I wear white.|I make your dinner.
jobs|Teacher|I ask questions I know the answer to.|I work with a board.|You see me at school.
jobs|Pilot|I wear a uniform.|I see a lot of clouds.|I fly planes.
jobs|Farmer|I get up early.|The weather matters to me.|I grow food.
jobs|Firefighter|I slide down a pole.|I drive a red truck.|I carry a hose.
history|Napoleon Bonaparte;Napoleon|I was an emperor.|I died in exile on an island.|I lost at Waterloo.
history|Alexander the Great;Alexander|I became king very young.|I marched from Greece to India.|Aristotle was my teacher.
history|Christopher Columbus;Columbus|I sailed with three ships.|I was looking for a way to Asia.|I reached the Americas in 1492.
science|Thomas Edison;Edison|I held over a thousand patents.|I built a machine that played sound.|People link me with the light bulb.
science|Louis Pasteur;Pasteur|I studied tiny living things.|I made a vaccine against rabies.|Milk is treated with a method named after me.
science|Omar Khayyam;Khayyam|I was a mathematician and a poet.|I helped reform a calendar.|My quatrains are famous.
arts|Pablo Picasso;Picasso|I was a Spanish painter.|For a while I painted everything in blue.|I made Guernica.
arts|Charlie Chaplin;Chaplin|I made people laugh without words.|I walked in a funny way with a cane.|I played the Tramp.
arts|Agatha Christie|I wrote many mysteries.|One takes place on a train.|I created Hercule Poirot.
arts|Hafez|I was a Persian poet.|People use my book to tell fortunes.|My tomb is in Shiraz.
fiction|Little Red Riding Hood;Red Riding Hood|I visit my grandmother.|I wear a hood.|I met a wolf.
fiction|Snow White|I lived with seven friends.|I ate a bad apple.|A mirror talked about me.
fiction|King Arthur;Arthur|I pulled a sword from a stone.|My table was round.|My castle was Camelot.
fiction|Scheherazade|I tell stories.|I always stop before the end.|A thousand and one nights are mine.
fiction|Don Quixote|I read too many books.|My friend is Sancho.|I fought windmills.
animals|Rabbit|My ears are long.|I live in a burrow.|I hop.
animals|Spider|I have eight legs.|I weave.|I eat flies.
animals|Owl|I am awake at night.|I can turn my head very far.|I hoot.
animals|Bee;Honeybee|I have a queen.|I dance to give directions.|I make honey.
jobs|Doctor|My handwriting is famous.|I listen to hearts.|I write prescriptions.
jobs|Baker|I start before sunrise.|My hands are covered in flour.|I make bread.
jobs|Tailor|I always have a tape measure.|I work with needle and thread.|I make suits.
jobs|Referee|Both sides complain about me.|I have a whistle.|I carry yellow and red cards.`,
  // option | option
  dilemma: `
Be able to fly|Be able to breathe underwater
Always be ten minutes late|Always be twenty minutes early
Only eat breakfast food|Only eat dinner food
Have a pet dragon|Have a pet dinosaur
Live in a treehouse|Live on a boat
Talk to animals|Speak every human language
Have summer all year|Have winter all year
Give up music|Give up films
Be the funniest person in the room|Be the smartest person in the room
Travel to the past|Travel to the future
Always have to sing instead of speak|Always have to dance instead of walk
Have a robot that cooks|Have a robot that cleans
Explore the deep ocean|Explore space
Be famous now|Be remembered long after you are gone
Never use a phone again|Never watch a screen for fun again
Have one very close friend|Have many good friends
Be able to pause time|Be able to rewind ten seconds
Eat something very spicy|Eat something very sour
Sleep in a tent in the rain|Sleep in a haunted castle
Win a cooking show|Win a dance show
Have a tail|Have antlers
Know how every story ends|Never be able to finish a story
Be a master chess player|Be a master chef
Go without dessert for a year|Go without bread for a year
Have a garden on the moon|Have a house under the sea
Wear your clothes inside out|Wear two different shoes
Always win at board games|Always win at sports
Have hands that glow|Have hair that changes colour
Be able to draw anything|Be able to play any instrument
Spend a day as your pet|Let your pet spend a day as you
Find a hidden treasure|Find a hidden room in your house
Read minds|Be invisible
Always be stuck in traffic|Always be stuck in a queue
Give up tea|Give up coffee
Live in the mountains|Live by the sea
Always have to shout|Always have to whisper
Have a car that flies|Have a house that walks
Wear the same outfit every day|Wear a strange outfit every day
A week without internet|A week without sweets
Make every animal sound|Walk like every animal
Direct a film|Star in a film
Be the strongest person alive|Be the fastest person alive
Smell of fried onions|Smell of garlic
Choose your dreams|Never need to sleep
Have an imaginary friend|Have a twin
Have read every book|Have seen every country
Be as tall as a giraffe|Be as small as a cat
Wear sandals in winter|Wear a coat in summer
Eat soup with a fork|Eat cake with chopsticks
Hiccup whenever you laugh|Dance whenever you sneeze
Live in a comedy|Live in an adventure film
Be the teacher for a week|Be the head of the school for a week
Always know the time|Always know which way is north
Arrive first at every party|Leave last from every party
Have beautiful handwriting|Have a beautiful voice
Swim with a shark|Camp with a bear
Never get lost|Never lose anything
Interpret for animals|Guide tourists in space
A home full of plants|A home full of books
Always be the host|Always be the guest
Eat sweet pizza|Eat salty ice cream
Have green hair|Have pink eyebrows
Make a great invention|Find an unknown island
Win a laughing contest|Win a contest of not laughing
Look after ten kittens|Look after one baby elephant
Be a child for a day|Be a hundred for a day
Have rain every day|Never have rain again
Sleep on a cloud|Sleep on the water
Have everyone laugh at your jokes|Have everyone follow your advice
Go round the world by train|Go round the world by ship`,
  five: `
Name three yellow things
Name three animals with stripes
Name three things in a kitchen
Name three things that fly
Name three countries in Europe
Name three sports with a ball
Name three breakfast foods
Name three things you wear on your feet
Name three musical instruments
Name three things at the beach
Name three words that rhyme with "cat"
Name three fruits that are red
Name three things that are cold
Name three things in a school bag
Name three jobs that need a uniform
Name three animals that live in water
Name three things with wheels
Name three board or card games
Name three things that make noise
Name three vegetables
Name three things you do before bed
Name three things that are round
Name three ice cream flavours
Name three things you find in a park
Name three animals smaller than a cat
Name three things made of glass
Name three planets
Name three reasons to be late
Name three things that smell good
Name three things you can open
Name three fairy tale characters
Name three things that need batteries
Name three capital cities
Name three things in the sky
Name three things you can read
Name three pizza toppings
Name three things that are soft
Name three things you take on a trip
Name three birds
Name three things that melt
Name three green things
Name three blue things
Name three rivers or lakes
Name three desserts
Name three things in a fridge
Name three jungle animals
Name three things that start with "B"
Name three things that start with "S"
Name three names for a girl
Name three names for a boy
Name three Olympic sports
Name three things you see on a plane
Name three things you do in winter
Name three things you do in summer
Name three sharp things
Name three kinds of bread
Name three things you can write with
Name three proverbs
Name three words that rhyme with "day"
Name three sticky things
Name three rooms in a house
Name three drinks
Name three insects
Name three wooden things
Name three playground games
Name three farm animals
Name three heavy things
Name three things you do every morning
Name three soups
Name three things sold at a market
Name three things that give light
Name three excuses for missing homework
Name three singers or bands
Name three countries in Asia`,
  // difficulty | word ; alternatives
  draw: `
1|Sun
1|House
1|Tree
1|Cat
1|Fish
1|Star
1|Flower
1|Apple
1|Car
1|Boat;Ship
1|Moon
1|Ladder
1|Umbrella
1|Snowman
1|Balloon
1|Key
2|Bicycle;Bike
2|Rainbow
2|Castle
2|Guitar
2|Rocket
2|Volcano
2|Octopus
2|Windmill
2|Dragon
2|Camel
2|Toothbrush
2|Bridge
2|Pineapple
2|Spider web
2|Hot air balloon
2|Lighthouse
3|Traffic jam
3|Earthquake
3|Birthday party
3|Shadow
3|Time machine
3|Jungle
3|Roller coaster
3|Gravity
3|Treasure map
3|Solar system
3|Echo
3|Homework
1|Butterfly
1|Eye
1|Hand
1|Shoe
1|Hat
1|Glasses
1|Cloud
1|Rain
1|Egg
1|Heart
1|Table
1|Chair
1|Banana
1|Carrot
1|Snake
1|Light bulb;Lamp
2|Elephant
2|Giraffe
2|Aeroplane;Airplane;Plane
2|Train
2|Robot
2|Penguin
2|Ice cream
2|Birthday cake;Cake
2|Camera
2|Clock;Watch
2|Teapot
2|Crab
2|Palm tree
2|Astronaut
2|Candle
2|Hedgehog
2|Mermaid
2|Scarecrow
3|Dream
3|Lost
3|Party
3|Treasure island
3|Journey
3|Storm
3|Recycling
3|Fishing
3|Time
3|Gift shop`,
};
