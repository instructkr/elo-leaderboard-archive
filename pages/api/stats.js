
import PocketBase from 'pocketbase';

const pb = new PocketBase("http://127.0.0.1:8090");
const authData = await pb.admins.authWithPassword('email@email.com', 'password');

async function getStats() {
    // return logs count and models count
    const logsCount = (await pb.collection('logs').getList(1, 1)).totalItems;
    const modelsCount = (await pb.collection('models').getList(1, 1)).totalItems;

    return { logsCount: logsCount, modelsCount: modelsCount };
}

export default async (req, res) => {
    try {
        if (req.method === 'GET') {
            return res.status(200).json(await getStats());
        } else {
            res.setHeader('Allow', ['GET']);
            res.status(405).end(`Method ${req.method} Not Allowed`);
        }
    } catch (error) {
        console.error('Request handling error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};