# YouTube Moderation Practicum
 <details/>
<Summary>New! - Alembic Setup</Summary>
  Do this after setting up the SQL db of your choice, there are instructions in the Backend Setup section.
  
  Alembic manages the database, updating it to keep up with other people's changes.
  
  Be sure to run the following command in /API/: `uv run alembic upgrade head` 

  Run that command regularly, it updates you database to any changes that another person may have made and pushed to the github.
  
  To alter the database, you must make a migration: `alembic revision --autogenerate -m "create account table"`

  Using --autogenerate should automatically add your schema changes in a migration, which should in turn update other people's databases when they run `uv run alembic upgrade head`
 </details>
<details/>
<Summary>Backend Setup</Summary>
Be sure you have python installed. You can do so at https://www.python.org/downloads/

Create a virtual environment for python.
- Run `venv\Scripts\activate.bat`
- Or use an inbuilt IDE method to create a virtual environment.

Create an `.env` file in the outermost dir like /Youtube-Moderation-Practicum/.env where the API and Web Folders are located.

Add the following into the file:
```
DATABASE_URL=postgresql+psycopg://username:password@localhost:5432/nameofdatabase
YOUTUBE_API_KEY=[your own api key here]
```

Run the following command to install the python libraries: `pip install -r requirements.txt`

You could also run the following if you have uv installed: `uv add -r requirements.txt`

If you add another library to the python portion of the project ALWAYS RUN `pip freeze > requirements.txt`

Install PgAdmin onto your computer `https://www.enterprisedb.com/downloads/postgres-postgresql-downloads`

Set a password on installation, replace where `password` is in DATABASE_URL with the password you set.

You can uncheck StackBuilder on installation.

On the PgAdmin main page expand Servers, Expand PostgresSQL 18 and right click on the databases folder.

Create a new database and name it `Youtube` or something like that, you don't have to change any of the other settings.

In the DATABASE_URL in the .env file, replace `username` with the owner of the database, by default the owner is postgres.

To run FastAPI `cd` into the /API/ folder while in the terminal.

So the terminal line when running fastAPI should look like:

`C:/dir_to_the_repo/YouTube-Moderation-Porject/API/> uv run fastapi dev`

You might need to run `pip install uv` if this doesn't work
</details>
<details/>
 <Summary>Frontend Setup</Summary>
Install node.js
 - I suggest using this script (run with Git Bash): `https://github.com/nvm-sh/nvm/blob/v0.40.8/install.sh`

`cd` into the /Web/ scope of your terminal and then run these commands:

Run `npm install`

Run `npm run dev` to run the frontend
</details>
