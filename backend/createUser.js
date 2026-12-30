'use strict';

const bcrypt = require('bcryptjs');
const pool   = require('./helpers/mysqlpool-knmi.helper');

const USER = {
    firstName: 'William',
    lastName:  'Oorschot',
    email:     'woorschot67@gmail.com',
    password:  process.env.BBQ_USER_PASSWORD,
    active:    1
};

if (!USER.password) {
    console.error('Set the environment variable BBQ_USER_PASSWORD to the password of the new user.');
    process.exit(1);
}

(async () => {
    const db   = pool.promise();
    const hash = await bcrypt.hash(USER.password, 10);
    await db.execute(
        'INSERT INTO users (firstName, lastName, email, password, active) VALUES (?,?,?,?,?)',
        [USER.firstName, USER.lastName, USER.email, hash, USER.active]
    );
    console.log(`User created: ${USER.email}`);
    process.exit(0);
})().catch(err => { console.error(err); process.exit(1); });
