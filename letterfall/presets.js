/* Letterfall — preset texts. All public domain (Happy Birthday since the 2016
   Marya v. Warner/Chappell ruling), bar Sunday, which is a song title only. Each brings its own
   title / author / date for the three detail lines. */

export const PRESETS = [
    {
        id: 'row',
        name: 'Row, row, row',
        lines: ['Row, Row, Row Your Boat', 'Traditional', '1852'],
        text: 'Row, row, row your boat\nGently down the stream\nMerrily, merrily, merrily, merrily\nLife is but a dream',
    },
    {
        id: 'invictus',
        name: 'Invictus',
        lines: ['Invictus', 'William Ernest Henley', '1875'],
        text: `Out of the night that covers me,
Black as the pit from pole to pole,
I thank whatever gods may be
For my unconquerable soul.

In the fell clutch of circumstance
I have not winced nor cried aloud.
Under the bludgeonings of chance
My head is bloody, but unbowed.

Beyond this place of wrath and tears
Looms but the Horror of the shade,
And yet the menace of the years
Finds and shall find me unafraid.

It matters not how strait the gate,
How charged with punishments the scroll,
I am the master of my fate,
I am the captain of my soul.`,
    },
    {
        id: 'sonnet18',
        name: 'Sonnet 18',
        lines: ['Sonnet 18', 'William Shakespeare', '1609'],
        text: `Shall I compare thee to a summer's day?
Thou art more lovely and more temperate:
Rough winds do shake the darling buds of May,
And summer's lease hath all too short a date;
Sometime too hot the eye of heaven shines,
And often is his gold complexion dimm'd;
And every fair from fair sometime declines,
By chance or nature's changing course untrimm'd;
But thy eternal summer shall not fade,
Nor lose possession of that fair thou ow'st;
Nor shall death brag thou wander'st in his shade,
When in eternal lines to time thou grow'st:
So long as men can breathe or eyes can see,
So long lives this, and this gives life to thee.`,
    },
    {
        id: 'birthday',
        name: 'Birthday',
        lines: ['Happy Birthday', 'Mildred J. Hill & Patty Hill', '1893'],
        text: 'Happy Birthday',
    },
    {
        id: 'humpty',
        name: 'Humpty Dumpty',
        lines: ['Humpty Dumpty', 'Traditional', '1797'],
        text: "Humpty Dumpty sat on a wall,\nHumpty Dumpty had a great fall.\nAll the king's horses and all the king's men\nCouldn't put Humpty together again.",
    },
    {
        // The song's lyrics are under copyright, so this one is just its title.
        id: 'sunday',
        name: 'Sunday',
        lines: ['Sunday Bloody Sunday', 'U2', '1983'],
        text: 'Sunday, Bloody Sunday',
    },
];
