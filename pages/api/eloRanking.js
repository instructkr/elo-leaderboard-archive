
import PocketBase from 'pocketbase';

const pb = new PocketBase("http://127.0.0.1:8090");
const authData = await pb.admins.authWithPassword('email@email.com', 'password');

async function getEloRanking() {
    var modelData = await pb.collection('models').getFullList({ sort: '-modelElo' });
    let rank = 1;

    for (let i = 0; i < modelData.length; i++) {
        if (i > 0 && modelData[i].modelElo !== modelData[i - 1].modelElo) {
            rank = i + 1;
        }
        modelData[i].modelRank = rank;

        // add up model win, lose, draw
        modelData[i].modelMatches = Number(modelData[i].modelWin + modelData[i].modelLose + modelData[i].modelDraw);
    }

    modelData = modelData.map(({ modelElo, modelLose, modelWin, modelDraw, modelName, modelUrl, modelRank, modelMatches }) => ({ modelElo, modelLose, modelWin, modelDraw, modelName, modelUrl, modelRank, modelMatches }));

    return modelData;
}


export default async (req, res) => {
    try {
        if (req.method === 'GET') {
            return res.status(200).json(await getEloRanking());
        } else {
            res.setHeader('Allow', ['GET']);
            res.status(405).end(`Method ${req.method} Not Allowed`);
        }
    } catch (error) {
        console.error('Request handling error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};