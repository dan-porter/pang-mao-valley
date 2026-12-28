/* Everything that talks to Firebase. The settings below only identify the project: they are not secret.
   What people may read or change is decided by the security rules in the Firebase console. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getFirestore, doc, collection, getDoc, setDoc, deleteDoc, addDoc, onSnapshot, query, orderBy, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

const app = initializeApp({
 apiKey: 'AIzaSyBLedQBWDcn6z4deD48YBzIuVP46bk1qZU',
 authDomain: 'pang-mao-valley.firebaseapp.com',
 projectId: 'pang-mao-valley',
 storageBucket: 'pang-mao-valley.firebasestorage.app',
 messagingSenderId: '460337015567',
 appId: '1:460337015567:web:2dfaae02b2359ee7ec6c7a'
});
const db = getFirestore(app), auth = getAuth(app);
const LIVE = doc(db, 'campaign/live'), UNDO = doc(db, 'campaign/undo'), CLUB = doc(db, 'private/club'), INBOX = collection(db, 'inbox');

/* the campaign: everyone can read it, only the organiser can save it */
export const watch = (next, fail) => onSnapshot(LIVE, s => next(s.exists() ? s.data() : null, s.metadata.fromCache), fail);
export const save = d => setDoc(LIVE, d);
export const saveUndo = d => d ? setDoc(UNDO, d) : deleteDoc(UNDO);
export const loadUndo = async () => { const s = await getDoc(UNDO); return s.exists() ? s.data() : null; };

/* reports waiting for approval: anyone with the club password can add one, only the organiser can see them */
export const send = (code, pass) => addDoc(INBOX, {code, pass, at:serverTimestamp()});
export const watchInbox = (next, fail) => onSnapshot(query(INBOX, orderBy('at')), s => next(s.docs.map(d => ({id:d.id, code:String(d.data().code)}))), fail);
export const drop = ids => Promise.all(ids.map(id => deleteDoc(doc(INBOX, id))));

/* the organiser: the rules let one Google account read the club password, so reading it is the test */
export const loadPass = async () => { const s = await getDoc(CLUB); return s.exists() ? s.data().pass : ''; };
export const savePass = pass => setDoc(CLUB, {pass});
export const watchUser = next => onAuthStateChanged(auth, next);
export const signIn = () => { const g = new GoogleAuthProvider(); g.setCustomParameters({prompt:'select_account'}); return signInWithPopup(auth, g); };
export const leave = () => signOut(auth);
