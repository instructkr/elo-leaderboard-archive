// apiUtils.js
import axios from 'axios';
import fetch from 'node-fetch';
import PocketBase from 'pocketbase';
import { Mutex } from 'async-mutex';

const RUNPODKey = "REDACTED";
const OPENAIKey = "REDACTED";
const GOOGLEKey = "REDACTED";
const UPSTAGEKey = "REDACTED";
const ANTHROPICKey = "REDACTED";

//모델 데이터, Eval 락
const modelDataMutex = new Mutex();
const EvalSubmitterMutex = new Mutex();

const pb = new PocketBase("http://127.0.0.1:8090");
const authData = await pb.admins.authWithPassword('email@email.com', 'password');
let modelData = await pb.collection('models').getFullList({ sort: '-created' });

let responseCache = {};

function calculateChatCount(model) {
    // modelWin, modelLose, modelDraw 값을 합하여 챗 횟수를 계산
    return model.modelWin + model.modelLose + model.modelDraw;
}

function getRandomWeightedModel(modelData) {
    const weights = modelData.map(model => calculateChatCount(model));
    const maxChatCount = Math.max(...weights);
    const adjustedWeights = weights.map(weight => Math.round(maxChatCount * 1.08) - weight); // 임의 가중치 적용했음.
    const totalWeight = adjustedWeights.reduce((acc, weight) => acc + weight, 0);

    // 디버깅 함수로 지워도 됨
    let start = 0;
    console.log('Model Name | Model Index | Probability | Index Range');
    adjustedWeights.forEach((weight, index) => {
        const probability = (weight / totalWeight * 100).toFixed(2);
        console.log(`${modelData[index].modelName} | ${index} | ${probability}% | [${start}, ${start + weight - 1}]`);
        start += weight;
    });

    let randomNum = Math.floor(Math.random() * totalWeight);

    for (let i = 0; i < adjustedWeights.length; i++) {
        randomNum -= adjustedWeights[i];
        if (randomNum < 0) {
            return modelData[i];
        }
    }
}

function getRandomModelExcept(modelData, excludeId) {
    const filteredModels = modelData.filter(model => model.id !== excludeId);
    if (filteredModels.length === 0) return null;
    const randomIndex = Math.floor(Math.random() * filteredModels.length);
    return filteredModels[randomIndex];
}

async function getTwoRandomModelConsideringElo() {
    const release = await modelDataMutex.acquire();
    try {
        const firstModel = getRandomWeightedModel(modelData);
        let secondModel;
        do {
            secondModel = getRandomModelExcept(modelData, firstModel.id);
        } while (!secondModel);
        const models = [firstModel, secondModel];
        const shuffledModels = models.sort(() => Math.random() - 0.5);
        console.log(shuffledModels[0].modelName, shuffledModels[1].modelName);
        return shuffledModels;
    } finally {
        release();
    }
}


function updateElo(winnerElo, loserElo, draw = false) {
    const K = 6;
    const expectedScoreWinner = 1 / (1 + Math.pow(10, (loserElo - winnerElo) / 400));
    const expectedScoreLoser = 1 / (1 + Math.pow(10, (winnerElo - loserElo) / 400));
    const scoreWinner = draw ? 0.5 : 1;
    const scoreLoser = draw ? 0.5 : 0;

    const newWinnerElo = Number((winnerElo + K * (scoreWinner - expectedScoreWinner)).toFixed(1));
    const newLoserElo = Number((loserElo + K * (scoreLoser - expectedScoreLoser)).toFixed(1));

    return [newWinnerElo, newLoserElo];
}
const findModels = (modelIds) => modelIds.map(modelId => modelData.find(m => m.id === modelId));

function cleanupCache(cache) {
    const now = new Date().getTime();
    Object.keys(cache).forEach(key => {
        if (now - cache[key].timestamp > 600000) { // 3분
            delete cache[key];
        }
    });
}

async function OpenaiFormStarter(apiKey, model, uuid, userInput, temperature, topP) {
    const response = await fetch(model.modelEndpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: model.modelPrompt,
            messages: [{ role: "user", content: userInput }],
            stream: true,
            temperature: temperature,
            top_p: topP,
            max_tokens: 1024,
        })
    });

    const stream = response.body;

    const streamPromise = new Promise((resolve, reject) => {
        let synthesizer = Buffer.from('');

        stream.on('data', chunk => {
            synthesizer.toString('utf8').replace("data: ", "").replace(/\n\n$/, "").split("\n\ndata: ").forEach(value => {
                try {
                    const parsed = JSON.parse(value)['choices'][0];
                    responseCache[uuid].Response_Cache[model.id].response += parsed['delta']['content'] || "";

                    synthesizer = Buffer.from('');
                } catch (error) {
                }
            });

            chunk.toString('utf8').replace("data: ", "").replace(/\n\n$/, "").split("\n\ndata: ").forEach(value => {
                try {
                    const parsed = JSON.parse(value)['choices'][0];
                    responseCache[uuid].Response_Cache[model.id].response += parsed['delta']['content'] || "";

                    synthesizer = Buffer.from('');
                } catch (error) {
                    synthesizer = Buffer.concat([synthesizer, chunk]);
                }
            });
        });

        stream.on('end', () => {
            // console.log('Streaming ended.');
            responseCache[uuid].Response_Cache[model.id].isended = true;
            resolve();
        });

        stream.on('error', error => {
            console.error('Error occurred:', error);
            reject(error);
        });
    });

    return streamPromise;
}

async function startModelResponse(model, uuid, userInput, temperature, topP) {
    switch (model.inference) {
        case "openai":
            return OpenaiFormStarter(OPENAIKey, model, uuid, userInput, temperature, topP);
        case "upstage":
            return OpenaiFormStarter(UPSTAGEKey, model, uuid, userInput, temperature, topP);
        case "anthropic":
            const anthropic_response = await fetch(model.modelEndpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': ANTHROPICKey,
                    'anthropic-version': '2023-06-01'
                },
                body: JSON.stringify({
                    model: model.modelPrompt,
                    messages: [{ role: "user", content: userInput }],
                    stream: true,
                    temperature: temperature,
                    top_p: topP,
                    max_tokens: 1024,
                })
            });

            const anthropic_stream = anthropic_response.body;

            const anthropic_streamPromise = new Promise((resolve, reject) => {
                let buffer = '';
            
                anthropic_stream.on('data', (chunk) => {
                    buffer += chunk.toString(); // 버퍼에 데이터 추가
                    let pattern = /\n(?=event:)/g; // 'event:' 앞의 개행 문자에 대응되는 패턴
                    let splitData = buffer.split(pattern);
            
                    if (splitData.length > 1) {
                        // 마지막 조각을 제외한 모든 조각 처리
                        for (let i = 0; i < splitData.length - 1; i++) {
                            let dataSection = splitData[i].split('\ndata: ');
                            if (dataSection.length === 2) {
                                try {
                                    let jsonified_value = JSON.parse(dataSection[1]);
                                    if (jsonified_value.type === "error") {
                                        responseCache[uuid].Response_Cache[model.id].response += "\n\n**안전상의 이유 혹은 서버 이슈로 중단되었습니다.\n\n";
                                    } else if (jsonified_value.type === "content_block_delta" || jsonified_value.type === "message_delta") {
                                        responseCache[uuid].Response_Cache[model.id].response += jsonified_value.delta?.text || "";
                                    } else if (jsonified_value.type === "content_block_stop" || jsonified_value.type === "message_stop") {
                                        responseCache[uuid].Response_Cache[model.id].isended = true;
                                        resolve();
                                    }
                                } catch (error) {
                                    console.error("JSON Parsing error:", error);
                                }
                            }
                        }
                        // 마지막 조각은 다음 데이터와 결합될 수 있으므로 버퍼에 보관
                        buffer = splitData[splitData.length - 1];
                    }
                });
            
                anthropic_stream.on('end', () => {
                    responseCache[uuid].Response_Cache[model.id].isended = true;
                    resolve();
                });
            
                anthropic_stream.on('error', (error) => {
                    console.error('Streaming error:', error);
                    reject(error);
                });
            });
            
            return anthropic_streamPromise;
            
            
        case "google":
            const google_response = await fetch(model.modelEndpoint + GOOGLEKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents: {
                        role: "user",
                        parts: [{ text: userInput }]
                    },
                    generation_config: {
                        temperature: temperature,
                        top_p: topP,
                        maxOutputTokens: 1024,
                    },
                    safety_settings: [
                        {
                            category: "HARM_CATEGORY_HARASSMENT",
                            threshold: "BLOCK_ONLY_HIGH"
                        },
                        {
                            category: "HARM_CATEGORY_HATE_SPEECH",
                            threshold: "BLOCK_ONLY_HIGH"
                        },
                        {
                            category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
                            threshold: "BLOCK_ONLY_HIGH"
                        },
                        {
                            category: "HARM_CATEGORY_DANGEROUS_CONTENT",
                            threshold: "BLOCK_ONLY_HIGH"
                        }
                    ]
                })
            });

            const google_stream = google_response.body;

            // console.log("google_stream", google_stream);

            const google_streamPromise = new Promise((resolve, reject) => {
                let synthesizer = Buffer.from('');

                google_stream.on('data', chunk => {
                    synthesizer.toString('utf8').replace("data: ", "").replace(/\n\n$/, "").split("\n\ndata: ").forEach(value => {
                        try {
                            let jsonified_value = JSON.parse(value);

                            if (jsonified_value?.promptFeedback?.blockReason || jsonified_value?.candidates[0]['finishReason'] == "SAFETY") {
                                responseCache[uuid].Response_Cache[model.id].response += "\n\n**안전상의 이유로 검열되었습니다.**\n\n";
                                return;
                            } else {
                                responseCache[uuid].Response_Cache[model.id].response += jsonified_value['candidates'][0]['content']['parts'][0]['text'] || "";
                            }

                            synthesizer = Buffer.from('');
                        } catch (error) {
                        }
                    });

                    chunk.toString('utf8').replace("data: ", "").replace(/\n\n$/, "").split("\n\ndata: ").forEach(value => {
                        try {
                            let jsonified_value = JSON.parse(value);

                            if (jsonified_value?.promptFeedback?.blockReason || jsonified_value?.candidates[0]['finishReason'] == "SAFETY") {
                                responseCache[uuid].Response_Cache[model.id].response += "\n\n**안전상의 이유로 검열되었습니다.**\n\n";
                                return;
                            } else {
                                responseCache[uuid].Response_Cache[model.id].response += jsonified_value['candidates'][0]['content']['parts'][0]['text'] || "";
                            }

                            synthesizer = Buffer.from('');
                        } catch (error) {
                            synthesizer = Buffer.concat([synthesizer, chunk]);
                        }
                    });
                });

                google_stream.on('end', () => {
                    synthesizer.toString('utf8').replace("data: ", "").replace(/\n\n$/, "").split("\n\ndata: ").forEach(value => {
                        try {
                            let jsonified_value = JSON.parse(value);

                            if (jsonified_value?.promptFeedback?.blockReason || jsonified_value?.candidates[0]['finishReason'] == "SAFETY") {
                                responseCache[uuid].Response_Cache[model.id].response += "\n\n**안전상의 이유로 검열되었습니다.**\n\n";
                                return;
                            } else {
                                responseCache[uuid].Response_Cache[model.id].response += jsonified_value['candidates'][0]['content']['parts'][0]['text'] || "";
                            }

                            synthesizer = Buffer.from('');
                        } catch (error) {
                        }
                    });

                    // console.log('Streaming ended.');
                    responseCache[uuid].Response_Cache[model.id].isended = true;
                    resolve();
                });

                google_stream.on('error', error => {
                    console.error('Error occurred:', error);
                    reject(error);
                });
            });

            return google_streamPromise;
        case "runpod":
            const data = {
                prompt: model.modelPrompt.replace("%s", userInput),
                stream: true,
                use_openai_format: false,
                apply_chat_template: false,
                sampling_params: {
                    temperature: temperature,
                    top_p: topP,
                    max_tokens: 1500,
                    stop: ["</s>", "\n\n\n\n"]
                }
            };

            const responsePromise = axios.post(model.modelEndpoint + "/run", {
                input: data,
                policy: {
                    "executionTimeout": 180000, // 180초 타임아웃
                }
            }, {
                headers: {
                    Authorization: `Bearer ${RUNPODKey}`,
                }
            });

            return responsePromise.then(response => response.data);
        default:
            throw new Error(`Unsupported model inference type: ${model.inference}`);
    }
}

async function getModelStream(endpoint, modelRId, modelId, responseId) {
    let data = {
        stream: {
            inference: (["google", "openai", "upstage", "anthropic"].includes(modelRId)) ? modelRId : "runpod",
            id: modelId
        }
    };
    
    if (data.stream.inference == "runpod") {
        const response = await axios.get(`${endpoint}/stream/${modelRId}`, {
            headers: { Authorization: `Bearer ${RUNPODKey}` }
        });

        let runpod_res = response.data;

        runpod_res.stream.inference = (["google", "openai", "upstage", "anthropic"].includes(modelRId)) ? modelRId : "runpod";
        runpod_res.stream.id = modelId;

        return runpod_res;
    } else {
        return {
            ...data,
            status: responseCache[responseId].Response_Cache[modelId].isended ? "COMPLETED" : "RUNNING"
        };
    }
}

function getStreamDelta(stream, responseId, previousResponse) {
    // console.log(stream.inference)
    if (stream.inference == "runpod") {
        return stream.map(output => {
            return output.output.choices ? output.output.choices.map(choice => choice.tokens ? choice.tokens.join("") : "").join("") : "";
        }).join("");
    } else {
        let response = responseCache[responseId].Response_Cache[stream.id].response;
        return (previousResponse == '') ? response : response.replace(previousResponse, "");
    }
}

async function updateModeldata() {
    const release = await modelDataMutex.acquire();

    try {
        modelData = await pb.collection('models').getFullList({ sort: '-created' });
    } finally {
        release();
    }
}

async function handleEvalSubmit(req, res) {
    const release = await EvalSubmitterMutex.acquire();

    try {
        const { index, responseId } = req.body;
        cleanupCache(responseCache);

        if (!responseCache[responseId]) {
            return res.status(404).json({ message: 'Not Found' });
        }

        let [modelOne, modelTwo] = findModels(responseCache[responseId].modelId);

        if (index == 0) {
            modelOne.modelWin += 1;
            modelTwo.modelLose += 1;
        } else if (index == 1) {
            modelOne.modelLose += 1;
            modelTwo.modelWin += 1;
        } else {
            modelOne.modelDraw += 1;
            modelTwo.modelDraw += 1;
        }

        const previousEloOne = modelOne.modelElo;

        if (index == 0) {
            const [newWinnerElo, newLoserElo] = updateElo(modelOne.modelElo, modelTwo.modelElo);
            modelOne.modelElo = newWinnerElo;
            modelTwo.modelElo = newLoserElo;
        } else if (index == 1) {
            const [newWinnerElo, newLoserElo] = updateElo(modelTwo.modelElo, modelOne.modelElo);
            modelTwo.modelElo = newWinnerElo;
            modelOne.modelElo = newLoserElo;
        } else {
            const [newEloOne, newEloTwo] = updateElo(modelOne.modelElo, modelTwo.modelElo, true);
            modelOne.modelElo = newEloOne;
            modelTwo.modelElo = newEloTwo;
        }

        await pb.collection('models').update(modelOne.id, modelOne);
        await pb.collection('models').update(modelTwo.id, modelTwo);
        await pb.collection('logs').create({
            modelA: modelOne.id,
            modelB: modelTwo.id,
            prompt: responseCache[responseId].modelPrompt,
            modelAResponse: responseCache[responseId].modelAResponse,
            modelBResponse: responseCache[responseId].modelBResponse,
            modelAEloDelta: modelOne.modelElo - previousEloOne,
            result: index,
            status: 'COMPLETED'
        });

        await updateModeldata();

        delete responseCache[responseId];

        return res.status(200).json({ status: 'EVALUATED', models: [modelOne.modelName, modelTwo.modelName] });
    } finally {
        release();
    }
}

async function handleStream(req, res) {
    const responseId = req.query.responseId;
    // console.log(`Response ID: ${responseId}, 현재 캐시:`, responseCache[responseId]);

    const [modelOneEndpoint, modelTwoEndpoint] = (responseCache[responseId].modelEndpoint);
    const modelStatuses = await Promise.all([
        getModelStream(modelOneEndpoint, responseCache[responseId].modelRId[0], responseCache[responseId].modelId[0], responseId),
        getModelStream(modelTwoEndpoint, responseCache[responseId].modelRId[1], responseCache[responseId].modelId[1], responseId)
    ]);
        
    if (Object.keys(responseCache[responseId].Response_Cache).length > 0) {
        while (true) {
            let isEmpty = Object.values(responseCache[responseId].Response_Cache).some(value => value.response === "");
            if (!isEmpty) {
                break;
            } else {
                await new Promise(resolve => setTimeout(resolve, 300));
            }
        }
    }

    const deltas = modelStatuses.map((status, index) => {
        const delta = getStreamDelta(status.stream, responseId, responseCache[responseId][index == 0 ? 'modelAResponse' : 'modelBResponse']);
        responseCache[responseId][index == 0 ? 'modelAResponse' : 'modelBResponse'] += delta;
        return delta;
    });

    const allCompleted = modelStatuses.every(status => status.status === "COMPLETED");
    return res.status(200).json({
        modelOneDelta: deltas[0],
        modelTwoDelta: deltas[1],
        status: allCompleted ? 'COMPLETED' : 'RUNNING',
    });
}

async function handleStarter(req, res) {
    const { modelContext: userInput, temperature = 0.6, topP = 0.8 } = req.body;

    if (!userInput) {
        return res.status(400).json({ message: 'Missing Input' });
    }

    // 500자 이상 차단
    if (userInput.length > 500) {
        return res.status(400).json({ message: 'Too Long Input' });
    }

    const [modelOne, modelTwo] = await getTwoRandomModelConsideringElo();
    const uuid = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

    responseCache[uuid] = {
        modelId: [modelOne.id, modelTwo.id],
        modelEndpoint: [modelOne.modelEndpoint, modelTwo.modelEndpoint],
        Response_Cache: {},
        modelAResponse: "",
        modelBResponse: "",
        modelPrompt: userInput,
        timestamp: new Date().getTime(),
    };

    const processModelResponse = async (model, uuid, userInput, temperature, topP) => {
        const promiseStatus = startModelResponse(model, uuid, userInput, temperature, topP);

        if (model.inference === "runpod") {
            const response = await promiseStatus;
            return response.id;
        } else {
            responseCache[uuid].Response_Cache[model.id] = { response: "", isended: false };
            return model.inference;
        }
    };

    responseCache[uuid].modelRId = [
        await processModelResponse(modelOne, uuid, userInput, temperature, topP),
        await processModelResponse(modelTwo, uuid, userInput, temperature, topP)
    ];

    res.status(200).json({
        responseId: uuid,
    });
}

export default async (req, res) => {
    try {
        if (req.method === 'POST') {
            if (typeof req.body.index !== 'undefined' && req.body.responseId) {
                await handleEvalSubmit(req, res);
            } else {
                await handleStarter(req, res);
            }
        } else if (req.method === 'GET') {
            await handleStream(req, res);
        } else {
            res.setHeader('Allow', ['POST', 'GET']);
            res.status(405).end(`Method ${req.method} Not Allowed`);
        }
    } catch (error) {
        console.error('Request handling error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};